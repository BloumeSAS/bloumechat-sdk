import { Base } from "./Base";
import { BloumeChat } from "../bloumechat";
import { User } from "./User";
import type { Member } from "./Member";
import { Channel } from "./Channel";
import type { Socket } from "socket.io-client";
import type { ActionRowPayload } from "../components/types";
import { emitWithAck } from "../gateway/emitWithAck";
import { toMessageBody, type EmbedInput, type MessageEditOptions, type MessageSendOptions } from "../util/messageBody";
import type { EmbedBuilder, EmbedPayload } from "./EmbedBuilder";
import { BloumeChatAuthError } from "../errors/BloumeChatAuthError";
import { ReactionCollector, type ReactionCollectorOptions } from "./ReactionCollector";
import type { PollDTO, ReactionUserDTO, MessageReactionEventData } from "./dto";

export type { ReactionUserDTO, MessageReactionEventData } from "./dto";
export { ReactionCollector, type ReactionCollectorOptions } from "./ReactionCollector";

/**
 * Represents a message on BloumeChat.
 */
export class Message extends Base {
    public id: string;
    public content: string;
    public author: User;
    public channelId: string;
    public serverId?: string;
    public createdAt: Date;
    public nonce?: string;
    public embeds: Array<EmbedPayload | Record<string, unknown>>;
    public rawData: any;
    public fileUrl: string | null;
    /** Buttons and menus. */
    public components: ActionRowPayload[];
    /** Set when the message carries a poll. */
    public poll: PollDTO | null;
    /** Set for the answer to a "/" command or a click: who asked, and with which command. */
    public interaction: { commandName: string | null; user: { publicId: string; name: string; image: string | null } | null } | null;

    constructor(client: BloumeChat, data: any) {
        super(client);
        this.id = data.publicId;
        // The server HTML-escapes message content at write time (XSS protection),
        // so the API always returns &lt;/&gt;/&amp; instead of raw <, >, & — decode
        // here so bot regexes/mention-parsers see the original characters.
        this.content = data.content ? data.content.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&") : "";
        this.author = client.users.cache.get(data.author?.publicId) || new User(client, data.author);
        this.channelId = data.channelPublicId;
        this.serverId = data.serverPublicId;
        this.createdAt = new Date(data.createdAt);
        this.nonce = data.nonce;
        this.embeds = data.embeds || [];
        this.rawData = data;
        this.fileUrl = data.fileUrl || null;
        this.components = data.components || [];
        this.poll = data.poll || null;
        this.interaction = data.interaction || null;
    }

    /**
     * The channel the message was sent in.
     */
    get channel(): Channel {
        return (
            this.client.channels.cache.get(this.channelId) ||
            new Channel(this.client, {
                id: this.channelId,
                publicId: this.channelId,
                serverId: this.serverId,
            })
        );
    }

    /**
     * The guild the message was sent in.
     */
    get guild() {
        if (!this.serverId) return null;
        return this.client.guilds.cache.get(this.serverId);
    }

    /**
     * The server member who sent this message (cached only — call
     * `client.members.fetch(serverId, userId)` first if it isn't cached yet).
     * Member.id is the membership's own publicId, not the user's, so this
     * looks up by (serverId, user.id) rather than a direct cache.get().
     */
    get member(): Member | null {
        if (!this.serverId) return null;
        return this.client.members.cache.find((m: any) => m.serverId === this.serverId && m.user?.id === this.author.id) || null;
    }

    /**
     * Replies to the message.
     */
    async reply(content: string | EmbedBuilder | MessageSendOptions, embeds?: EmbedInput[]): Promise<Message> {
        if (typeof content === "string") return this.client.sendMessage(this.channelId, { content, embeds, replyToId: this.id });
        return this.client.sendMessage(this.channelId, { ...("toJSON" in content ? { embeds: [content] } : content), replyToId: this.id });
    }

    /**
     * Edits the message. What is left out stays as it is; `components: []` removes the buttons.
     */
    async edit(options: string | EmbedBuilder | MessageEditOptions): Promise<Message> {
        const body = toMessageBody(options);
        await emitWithAck(this.socket("edit"), "message:edit", { messagePublicId: this.id, ...body });
        if (body.content !== undefined) this.content = body.content;
        if (body.embeds) this.embeds = body.embeds;
        if (body.components) this.components = body.components;
        return this;
    }

    /**
     * Deletes the message.
     */
    async delete(): Promise<void> {
        await emitWithAck(this.socket("delete"), "message:delete", { messagePublicId: this.id });
    }

    /**
     * Reacts to the message with an emoji (or takes the reaction back).
     */
    async react(emoji: string): Promise<void> {
        await emitWithAck(this.socket("react"), "message:react", { messagePublicId: this.id, emoji });
    }

    /** Ends the poll of this message before its time. */
    async closePoll(): Promise<void> {
        await emitWithAck(this.socket("closePoll"), "poll:close", { messagePublicId: this.id });
    }

    private socket(method: string): Socket {
        const socket = this.client.getSocket();
        if (!socket) throw new BloumeChatAuthError(`${method}() requires an active connection — call login() first.`);
        return socket;
    }

    /**
     * Pins the message to the channel.
     */
    async pin(): Promise<void> {
        await this.client.apiCall(`/chat/${this.channelId}/pin/${this.id}`, {
            method: "POST",
        });
    }

    /**
     * Unpins the message from the channel.
     */
    async unpin(): Promise<void> {
        await this.client.apiCall(`/chat/${this.channelId}/pin/${this.id}`, {
            method: "DELETE",
        });
    }

    /**
     * Fetches detailed information about users who reacted with a specific emoji.
     */
    async fetchReactions(emoji: string): Promise<ReactionUserDTO[]> {
        // Needs URL-encoding because emojis can contain special characters
        const urlEmoji = encodeURIComponent(emoji);
        const data = await this.client.apiCall(`/chat/${this.channelId}/reactions/${this.id}/details?emoji=${urlEmoji}`, {
            method: "GET",
        });
        // The endpoint returns every emoji's reaction group nested under
        // `reactions`, each with its own `users` array — flatten to just the
        // group matching `emoji`, mapped to the flat shape this method promises.
        const group = (data.reactions || []).find((r: any) => r.emoji === emoji);
        if (!group) return [];
        return group.users.map((u: any) => ({
            userPublicId: u.publicId,
            userName: u.name,
            userImage: u.image,
        }));
    }

    /**
     * Clears all reactions from the message.
     */
    async clearReactions(): Promise<void> {
        if (!this.client.getSocket()) throw new BloumeChatAuthError("clearReactions() requires an active connection — call login() first.");
        this.client.getSocket()?.emit("message:reaction_clear", { messagePublicId: this.id });
    }

    /**
     * Awaits a single batch of reactions on the message, resolving with the
     * last one collected (or `null` on timeout with no matches). For
     * collecting every reaction over a longer window, use
     * {@link Message.createReactionCollector} instead.
     * @param options max the maximum number of reactions, time the maximum time to wait in ms
     */
    awaitReactions(options: { max?: number; time?: number } = {}): Promise<MessageReactionEventData | null> {
        return new Promise(resolve => {
            const timeout = options.time
                ? setTimeout(() => {
                      this.client.off("messageReactionAdd", onReact);
                      resolve(null);
                  }, options.time)
                : null;

            let count = 0;
            let last: MessageReactionEventData | null = null;
            const onReact = (reaction: any, user: User, messagePublicId: string) => {
                if (messagePublicId !== this.id) return;
                count++;
                last = { messagePublicId, emoji: reaction.emoji, userPublicId: user.id };
                if (options.max && count >= options.max) {
                    if (timeout) clearTimeout(timeout);
                    this.client.off("messageReactionAdd", onReact);
                    resolve(last);
                }
            };

            this.client.on("messageReactionAdd", onReact);
        });
    }

    /**
     * Creates a {@link ReactionCollector} scoped to this message — fires
     * `collect` for every matching `messageReactionAdd` until `time`/`max`
     * is hit or `.stop()` is called.
     *
     * @example
     * const collector = message.createReactionCollector({
     *   filter: (reaction, user) => user.id === targetUserId,
     *   time: 60_000,
     * });
     * collector.on('collect', (reaction, user) => { ... });
     */
    createReactionCollector(options?: ReactionCollectorOptions): ReactionCollector {
        return new ReactionCollector(this.client, this.id, options);
    }
}
