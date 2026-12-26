import { io, Socket } from "socket.io-client";
import { EventEmitter } from "events";
import { User } from "./structures/User";
import { Message } from "./structures/Message";
import { DMChannel } from "./structures/DMChannel";
import { Invite } from "./structures/Invite";
import { UserManager } from "./managers/UserManager";
import { GuildManager } from "./managers/GuildManager";
import { ChannelManager } from "./managers/ChannelManager";
import { MemberManager } from "./managers/MemberManager";
import { VoiceManager } from "./managers/VoiceManager";
import { VoiceStateManager } from "./managers/VoiceStateManager";
import type { EmbedBuilder } from "./structures/EmbedBuilder";
import { RestManager, type ApiCallOptions } from "./rest/RestManager";
import { GatewayManager } from "./gateway/GatewayManager";
import { BloumeChatAuthError } from "./errors/BloumeChatAuthError";
import { CommandRegistry } from "./commands/CommandRegistry";
import { emitWithAck } from "./gateway/emitWithAck";
import { toMessageBody, toPoll, type MessageSendOptions } from "./util/messageBody";
import { uploadFile, type FileInput } from "./util/uploadFile";
import type { Collection } from "./util/Collection";
import { loadCommandsFromDirectory, type Command } from "./util/loadCommands";
import type { ActivityData, PresenceData, ClientEvents } from "./types";

export type { ActivityData, PresenceData, ActivityUpdateData, ClientEvents } from "./types";
export type { ApiCallOptions } from "./rest/RestManager";
export type { Command } from "./util/loadCommands";

const ALLOWED_HOSTS = new Set(["bloumechat.com", "api.bloumechat.com", "localhost"]);

// ─── Main client ──────────────────────────────────────────────────────────────

/**
 * The main hub for interacting with the BloumeChat API and WebSocket.
 *
 * @example
 * const { BloumeChat } = require('@bloume/chat');
 * const client = new BloumeChat();
 * client.on('ready', () => console.log('Ready!'));
 * client.login(process.env.BOT_TOKEN);
 */
export class BloumeChat extends EventEmitter {
    /** Bot's own User object (null before login) */
    public user: User | null = null;
    /** Manager for all users encountered */
    public users: UserManager;
    /** Manager for all guilds the bot is in */
    public guilds: GuildManager;
    /** Manager for all channels */
    public channels: ChannelManager;
    /** Manager for server members */
    public members: MemberManager;
    /** Manages the bot's voice connection (join a channel, play audio) */
    public voice: VoiceManager;
    /** Cache of every known user's current voice channel, built from `voice:*` gateway events. Prefer `member.voice`. */
    public voiceStates: VoiceStateManager;
    /**
     * `client.commands.register(...)` declares the "/" commands of the bot (see {@link CommandRegistry}).
     * It is also the collection of the text commands loaded via `loadCommands()`, keyed by name: dispatching those on messages is up to the bot.
     */
    public readonly commands: CommandRegistry;

    /** Date the client first became ready (null before login) */
    public readyAt: Date | null = null;

    private socket: Socket | null = null;
    private _isReady: boolean = false;

    // Bot token, kept out of enumerable/JSON/inspect output — see #_defineHiddenToken.
    private _token: string | null = null;

    private readonly rest: RestManager;
    private readonly gateway: GatewayManager;

    public readonly baseUrl: string = "https://bloumechat.com/api/v2";
    public readonly socketUrl: string = "https://api.bloumechat.com";
    /* Dev overrides:
    public readonly baseUrl: string = "http://localhost:3000/api/v2";
    public readonly socketUrl: string = "http://localhost:3001"; */

    constructor() {
        super();
        this.commands = new CommandRegistry(this);
        this.users = new UserManager(this);
        this.guilds = new GuildManager(this);
        this.channels = new ChannelManager(this);
        this.members = new MemberManager(this);
        this.voice = new VoiceManager(this);
        this.voiceStates = new VoiceStateManager(this);
        this.rest = new RestManager(this.baseUrl, () => this._token);
        this.gateway = new GatewayManager(this);
        this._defineHiddenToken();
        this._warnIfHostOverridden();
    }

    /**
     * Re-declares `_token` as non-enumerable so `console.log(client)`,
     * `JSON.stringify(client)`, and `util.inspect` never print the raw bot
     * token — a leaked log line is a common way bot tokens end up in CI
     * output or crash-report services.
     */
    private _defineHiddenToken(): void {
        Object.defineProperty(this, "_token", {
            value: null,
            writable: true,
            enumerable: false,
            configurable: false,
        });
    }

    /**
     * A subclass that overrides `baseUrl`/`socketUrl` to a third-party host
     * would silently exfiltrate the bot token to that host on every request.
     * We can't prevent overriding (readonly is a compile-time-only guard in
     * JS), so we warn loudly instead.
     */
    private _warnIfHostOverridden(): void {
        for (const url of [this.baseUrl, this.socketUrl]) {
            try {
                const { hostname, protocol } = new URL(url);
                const isKnownHost = [...ALLOWED_HOSTS].some(h => hostname === h || hostname.endsWith(`.${h}`));
                if (protocol !== "https:" && hostname !== "localhost" && hostname !== "127.0.0.1") {
                    console.warn(`[BloumeChat SDK] Insecure protocol "${protocol}" for ${url} — your bot token will be sent unencrypted.`);
                }
                if (!isKnownHost) {
                    console.warn(
                        `[BloumeChat SDK] baseUrl/socketUrl points to an unrecognized host ("${hostname}"). Your bot token will be sent to this host — make sure this is intentional.`
                    );
                }
            } catch {
                // Malformed URL — let the actual request fail with a clearer error later.
            }
        }
    }

    /** How long (ms) the client has been ready. Returns null if not yet ready. */
    get uptime(): number | null {
        return this.readyAt ? Date.now() - this.readyAt.getTime() : null;
    }

    /** @internal */
    public getSocket(): Socket | null {
        return this.socket;
    }

    /**
     * Builds a safe, non-circular snapshot of the client: redacts the bot token and
     * collapses the manager caches (and the raw socket/user structures, which all hold
     * a back-reference to this client) down to plain summaries. Without this, spreading
     * `this` directly — as a naive redaction shortcut would — keeps those circular
     * `structure.client === this` references intact, and `JSON.stringify()` throws
     * ("Converting circular structure to JSON") the moment any manager has cached data,
     * which defeats the point of a "safe to log" representation.
     */
    private _toSafeSnapshot(): Record<string, unknown> {
        const { users, guilds, channels, members, voice, voiceStates, socket, user, rest, gateway, commands, ...rest2 } = this as any;
        void rest;
        void gateway;
        return {
            ...rest2,
            _token: this._token ? "[REDACTED]" : null,
            user: user ? { id: user.id, username: user.username, tag: user.tag } : null,
            users: `[UserManager cache=${users.cache.size}]`,
            guilds: `[GuildManager cache=${guilds.cache.size}]`,
            channels: `[ChannelManager cache=${channels.cache.size}]`,
            members: `[MemberManager cache=${members.cache.size}]`,
            voice: `[VoiceManager connection=${voice.connection ? voice.connection.channelId : "none"}]`,
            voiceStates: `[VoiceStateManager cache=${voiceStates.cache.size}]`,
            commands: `[CommandRegistry size=${commands.size}]`,
            socket: socket ? "[Socket]" : null,
        };
    }

    /**
     * Redact the token in default Node.js console output (`console.log(client)`).
     * Only ever invoked via Node's runtime symbol lookup (`util.inspect`), so
     * TypeScript can't see a static reference — hence the suppression below.
     */
    // Using @ts-ignore below because @ts-expect-error itself errors (TS2578)
    // in configs where noUnusedLocals is off.
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore -- TS6133 (declared but never read) only under noUnusedLocals configs.
    private [Symbol.for("nodejs.util.inspect.custom")]() {
        return this._toSafeSnapshot();
    }

    /** Redact the token if a consumer does `JSON.stringify(client)`. */
    toJSON() {
        return this._toSafeSnapshot();
    }

    // ─── Login / Destroy ─────────────────────────────────────────────────────

    /**
     * Connects the bot to BloumeChat using the provided bot token.
     */
    async login(token: string): Promise<void> {
        if (!token || typeof token !== "string") {
            throw new BloumeChatAuthError("login() requires a non-empty bot token string.");
        }
        this._token = token;

        return new Promise((resolve, reject) => {
            this.socket = io(this.socketUrl, {
                auth: { token },
                transports: ["websocket"],
                reconnection: true,
                reconnectionAttempts: Infinity,
                reconnectionDelay: 1_000,
                reconnectionDelayMax: 30_000,
            });

            // All "just forward this event" / cache-mutation wiring lives in
            // GatewayManager — this client only owns the ready-sequencing below.
            this.gateway.attach(this.socket);

            this.socket.on("connect", () => {
                if (this._isReady) {
                    this.emit("reconnect");
                    return;
                }
                this.fetchSelf()
                    .then(async botUser => {
                        this.user = botUser;
                        await this.guilds.fetchAll();
                        await this.commands._syncOnLogin();
                        this._isReady = true;
                        this.readyAt = new Date();
                        this.emit("ready");
                        resolve();
                    })
                    .catch(reject);
            });

            this.socket.on("connect_error", error => {
                this.emit("error", error);
                if (!this._isReady) reject(error);
            });
        });
    }

    /**
     * Disconnects the bot and cleans up all listeners.
     */
    destroy(): void {
        this.voice.leave();
        if (this.socket) {
            this.socket.disconnect();
            this.socket = null;
        }
        this._isReady = false;
        this.readyAt = null;
        this._token = null;
        this.removeAllListeners();
    }

    // ─── API helper ──────────────────────────────────────────────────────────

    /**
     * Makes a raw authenticated call to the BloumeChat REST API.
     *
     * Requests are queued behind a small concurrency limit, time out after
     * `timeoutMs` (default 15s), and automatically retry with exponential
     * backoff on network errors or 429/502/503/504 responses (respecting a
     * `Retry-After` header when present).
     */
    public async apiCall(path: string, options: ApiCallOptions = {}): Promise<any> {
        return this.rest.request(path, options);
    }

    // ─── Messaging ───────────────────────────────────────────────────────────

    /**
     * Sends a message to a channel by its public ID.
     * Accepts a plain string, an EmbedBuilder, or a full payload object.
     */
    async sendMessage(channelId: string, options: string | EmbedBuilder | MessageSendOptions): Promise<Message> {
        const socket = this.socket;
        if (!socket) throw new BloumeChatAuthError("sendMessage() requires an active connection — call login() first.");

        const { content = "", embeds = [], components } = toMessageBody(options);
        const { replyToId, files = [], poll } = (typeof options === "string" ? {} : options) as MessageSendOptions;
        // The server would refuse it anyway: say it without waiting.
        if (!content && embeds.length === 0 && files.length === 0 && !poll) {
            throw new BloumeChatAuthError("sendMessage requires non-empty content, an embed, a file or a poll.");
        }

        const serverId = this.channels.cache.get(channelId)?.serverId;
        const urls = await Promise.all(files.map(file => this.uploadFile(file, serverId)));
        const nonce = Math.random().toString(36).substring(2, 15);
        const payload = {
            channelPublicId: channelId,
            content,
            embeds,
            replyToId,
            nonce,
            ...(components ? { components } : {}),
            ...(urls.length > 0 ? { fileUrl: urls.join(",") } : {}),
            ...(poll ? { poll: toPoll(poll) } : {}),
        };

        // The message comes back like any other one; the ack says at once when it is refused.
        let onMessage: ((message: Message) => void) | undefined;
        const published = new Promise<Message>(resolve => {
            onMessage = message => {
                if (message.nonce === nonce) resolve(message);
            };
            this.on("message", onMessage);
        });
        try {
            const ack = await Promise.race([emitWithAck(socket, "message:send", payload), published]);
            if (ack instanceof Message) return ack;
            const fallback = new Message(this, {
                ...payload,
                publicId: ack?.publicId,
                serverPublicId: serverId ?? undefined,
                createdAt: new Date().toISOString(),
                author: { publicId: this.user?.id, name: this.user?.username, tag: this.user?.tag, image: this.user?.avatar, isBot: true },
            });
            return await Promise.race([published, new Promise<Message>(resolve => setTimeout(() => resolve(fallback), 1_000))]);
        } finally {
            if (onMessage) this.off("message", onMessage);
        }
    }

    /**
     * Sends a file to BloumeChat and resolves to its address. `sendMessage({ files })` does it for you.
     * The size limit is the one of the bot's account, or of the server when it is boosted.
     */
    async uploadFile(file: FileInput, serverId?: string | null): Promise<string> {
        if (!this._token) throw new BloumeChatAuthError("uploadFile() requires an active connection — call login() first.");
        return uploadFile(this.socketUrl, this._token, file, serverId);
    }

    // ─── Presence ────────────────────────────────────────────────────────────

    /**
     * Sets the bot's rich presence activity.
     * Pass `null` to clear.
     */
    async setActivity(activity: ActivityData | null): Promise<void> {
        if (!this.socket) throw new BloumeChatAuthError("setActivity() requires an active connection — call login() first.");
        if (activity === null) {
            this.socket.emit("activity:update", { type: "none", name: "" });
            return;
        }
        this.socket.emit("activity:update", {
            type: activity.type,
            name: activity.name.substring(0, 128),
            details: activity.details?.substring(0, 64),
            startedAt: activity.startedAt ?? Date.now(),
        });
    }

    /**
     * Sets the bot's presence status.
     */
    async setStatus(status: "online" | "idle" | "dnd" | "invisible"): Promise<void> {
        if (!this.socket) throw new BloumeChatAuthError("setStatus() requires an active connection — call login() first.");
        this.socket.emit("presence:update", { status });
        if (this.user) this.user.status = status;
        await this.apiCall("/users/settings", { method: "PATCH", body: JSON.stringify({ status }) });
    }

    /**
     * Sets the bot's full presence (status + activity) in one call.
     */
    async setPresence(data: PresenceData): Promise<void> {
        if (!this.socket) throw new BloumeChatAuthError("setPresence() requires an active connection — call login() first.");
        if (data.status) await this.setStatus(data.status);
        if (data.activity !== undefined) await this.setActivity(data.activity);
    }

    // ─── Direct Messages ─────────────────────────────────────────────────────

    /**
     * Opens or creates a DM channel with a user by their public ID.
     *
     * @example
     * const dm = await client.createDM('USER_PUBLIC_ID');
     * await dm.send('Hello!');
     */
    async createDM(userId: string): Promise<DMChannel> {
        const data = await this.apiCall(`/channels/dm/${userId}`);
        return new DMChannel(this, data);
    }

    // ─── Invites / Server joining ─────────────────────────────────────────────

    /**
     * Resolves an invite code to get server information (read-only).
     *
     * A bot cannot join servers on its own — it must be added by a user who
     * has the permission to do so. Use this to inspect an invite or to obtain
     * an Invite object you can revoke (with MANAGE_INVITES).
     */
    async fetchInvite(code: string): Promise<Invite> {
        const data = await this.apiCall(`/invites/${code}`);
        return new Invite(this, code, data);
    }

    // ─── Search ───────────────────────────────────────────────────────────────

    /**
     * Searches messages in a channel by keyword.
     *
     * @example
     * const results = await client.searchMessages('CHANNEL_ID', 'hello world');
     */
    async searchMessages(channelId: string, query: string, options?: { limit?: number }): Promise<Message[]> {
        const q = new URLSearchParams({ q: query });
        if (options?.limit) q.append("limit", options.limit.toString());
        const data = await this.apiCall(`/chat/${channelId}/search?${q.toString()}`);
        return (data.messages || []).map((m: any) => new Message(this, m));
    }

    // ─── Commands ────────────────────────────────────────────────────────────

    /**
     * Loads every command module in `directoryPath` into `client.commands`,
     * replacing the fs.readdirSync + Map boilerplate bots otherwise have to
     * write themselves. Can be called multiple times (e.g. once per plugin
     * directory) — later loads add to `client.commands` rather than
     * replacing it. Dispatching a matched command on `messageCreate` is left
     * to the bot (prefix parsing, cooldowns, permission checks, etc. are all
     * bot-specific conventions the SDK doesn't impose).
     *
     * @example
     * await client.loadCommands(path.join(__dirname, 'commands'));
     * client.on('messageCreate', message => {
     *   const name = message.content.split(' ')[0].slice(1);
     *   client.commands.get(name)?.execute(message, client);
     * });
     */
    async loadCommands(directoryPath: string): Promise<Collection<string, Command>> {
        const loaded = await loadCommandsFromDirectory(directoryPath);
        for (const [name, command] of loaded) this.commands.set(name, command);
        return this.commands;
    }

    // ─── Internals ────────────────────────────────────────────────────────────

    private async fetchSelf(): Promise<User> {
        const data = await this.apiCall("/auth/me");
        const user = new User(this, data.user);
        this.users.cache.set(user.id, user);
        return user;
    }
}

/**
 * Type-only augmentation: teaches TypeScript the exact payload shape for
 * every event name so `client.on("messageCreate", msg => ...)` infers `msg:
 * Message` instead of `any`. Runtime behavior is unchanged (EventEmitter is
 * untyped at runtime); this only affects compile-time checking for consumers
 * of the published `.d.ts`.
 */
export declare interface BloumeChat {
    on<K extends keyof ClientEvents>(event: K, listener: (...args: ClientEvents[K]) => void): this;
    once<K extends keyof ClientEvents>(event: K, listener: (...args: ClientEvents[K]) => void): this;
    off<K extends keyof ClientEvents>(event: K, listener: (...args: ClientEvents[K]) => void): this;
    emit<K extends keyof ClientEvents>(event: K, ...args: ClientEvents[K]): boolean;
}
