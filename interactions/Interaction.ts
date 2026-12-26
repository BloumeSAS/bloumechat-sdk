import type { BloumeChat } from "../bloumechat";
import type { ModalBuilder } from "../components/ModalBuilder";
import type { ModalPayload } from "../components/types";
import { BloumeChatAuthError } from "../errors/BloumeChatAuthError";
import { emitWithAck } from "../gateway/emitWithAck";
import { Base } from "../structures/Base";
import { Channel } from "../structures/Channel";
import type { EmbedBuilder } from "../structures/EmbedBuilder";
import { User } from "../structures/User";
import { toMessageBody, type MessageEditOptions } from "../util/messageBody";
import { PermissionFlags } from "../util/Permissions";
import type { CommandInteraction } from "./CommandInteraction";
import type { ButtonInteraction, SelectInteraction } from "./ComponentInteraction";
import type { ModalInteraction } from "./ModalInteraction";
import type { InteractionPayload, InteractionReplyOptions } from "./types";

type Reply = string | EmbedBuilder | InteractionReplyOptions;

/**
 * Something a person did with the bot: a "/" command, a click, a choice or a form.
 *
 * The first answer must arrive within 3 seconds: `reply()`, `deferReply()`, `showModal()`,
 * and for buttons and menus `update()` or `deferUpdate()`. The bot can then complete
 * it for 15 minutes with `editReply()`, `followUp()` and `deleteReply()`.
 */
export abstract class Interaction extends Base {
    public readonly type: InteractionPayload["type"];
    /** The person who acted. */
    public readonly user: User;
    /** Their permissions in this channel. */
    public readonly permissions: bigint;
    public readonly channelId: string;
    /** Null in a private conversation. */
    public readonly serverId: string | null;
    /** No answer is accepted after this date. */
    public readonly expiresAt: Date;
    /** A first answer was accepted. */
    public answered = false;
    readonly #token: string;

    constructor(client: BloumeChat, data: InteractionPayload) {
        super(client);
        this.type = data.type;
        const cached = client.users.cache.get(data.user.publicId);
        this.user = cached ?? new User(client, data.user);
        if (!cached) client.users.cache.set(this.user.id, this.user);
        this.permissions = BigInt(data.user.permissions || 0);
        this.channelId = data.channelPublicId;
        this.serverId = data.serverPublicId;
        this.expiresAt = new Date(data.expiresAt);
        this.#token = data.token;
    }

    get guild() {
        return this.serverId ? this.client.guilds.cache.get(this.serverId) : undefined;
    }

    /** Always usable to send: only `id` and `serverId` are known until the channel is fetched. */
    get channel(): Channel {
        return (
            this.client.channels.cache.get(this.channelId) ??
            new Channel(this.client, { id: this.channelId, publicId: this.channelId, serverId: this.serverId })
        );
    }

    /** Printable form, without the secret that allows to answer. */
    toJSON(): Record<string, unknown> {
        return {
            ...this,
            client: undefined,
            permissions: this.permissions.toString(),
            user: { id: this.user.id, username: this.user.username, tag: this.user.tag },
        };
    }

    /** True when the person has this permission here (administrators have all of them). */
    hasPermission(permission: bigint): boolean {
        return (this.permissions & PermissionFlags.ADMINISTRATOR) !== 0n || (this.permissions & permission) === permission;
    }

    /** A "/" command, with this name when one is given. */
    isCommand(name?: string): this is CommandInteraction {
        return this.type === "command" && (name === undefined || (this as unknown as CommandInteraction).commandName === name);
    }

    isButton(customId?: string): this is ButtonInteraction {
        const self = this as unknown as ButtonInteraction;
        return this.type === "component" && self.componentType === "button" && (customId === undefined || self.customId === customId);
    }

    isSelect(customId?: string): this is SelectInteraction {
        const self = this as unknown as SelectInteraction;
        return this.type === "component" && self.componentType === "select" && (customId === undefined || self.customId === customId);
    }

    isModal(customId?: string): this is ModalInteraction {
        return this.type === "modal" && (customId === undefined || (this as unknown as ModalInteraction).customId === customId);
    }

    /** Answers with a message. Resolves to its id. */
    async reply(options: Reply): Promise<string | null> {
        return this.first("reply", await this.toData(options));
    }

    /** Shows "thinking…" and leaves 15 minutes to answer with `editReply()`. */
    async deferReply(options: { ephemeral?: boolean } = {}): Promise<void> {
        await this.first("defer", options);
    }

    /** Changes the first answer. */
    async editReply(options: string | EmbedBuilder | MessageEditOptions): Promise<void> {
        await this.respond("edit_reply", toMessageBody(options));
    }

    /** Removes the first answer. */
    async deleteReply(): Promise<void> {
        await this.respond("delete_reply");
    }

    /** One more message, after the first answer (10 at most). */
    async followUp(options: Reply): Promise<string | null> {
        return this.respond("follow_up", await this.toData(options));
    }

    /** Opens a form. The answers arrive as a new interaction (`isModal()`). */
    async showModal(modal: ModalBuilder | ModalPayload): Promise<void> {
        await this.first("show_modal", "toJSON" in modal ? modal.toJSON() : modal);
    }

    protected async first(action: string, data: object = {}): Promise<string | null> {
        const id = await this.respond(action, data);
        this.answered = true;
        return id;
    }

    private async respond(action: string, data: object = {}): Promise<string | null> {
        const socket = this.client.getSocket();
        if (!socket) throw new BloumeChatAuthError("Answering an interaction requires an active connection — call login() first.");
        const ack = await emitWithAck(socket, "interaction:respond", { token: this.#token, action, data });
        return typeof ack?.messagePublicId === "string" ? ack.messagePublicId : null;
    }

    private async toData(options: Reply): Promise<object> {
        const { ephemeral, files } = (
            typeof options === "string" || !("ephemeral" in options || "files" in options) ? {} : options
        ) as InteractionReplyOptions;
        if (ephemeral && files?.length) throw new Error("An ephemeral answer cannot carry files.");
        const urls = files ? await Promise.all(files.map(file => this.client.uploadFile(file, this.serverId))) : [];
        return { ...toMessageBody(options), ...(ephemeral ? { ephemeral } : {}), ...(urls.length > 0 ? { fileUrl: urls.join(",") } : {}) };
    }
}
