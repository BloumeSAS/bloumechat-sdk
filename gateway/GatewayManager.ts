import type { Socket } from "socket.io-client";
import type { BloumeChat } from "../bloumechat";
import type { ActivityUpdateData } from "../types";
import { Message } from "../structures/Message";
import { Role } from "../structures/Role";
import { Guild } from "../structures/Guild";
import { Member } from "../structures/Member";
import { User } from "../structures/User";
import { createInteraction } from "../interactions/createInteraction";
import type { InteractionPayload } from "../interactions/types";
import { forwardEvents } from "./events";
import { ReactionDiffTracker, type ReactionSnapshotEntry } from "./ReactionDiffTracker";

/**
 * Wires every "forward this socket event to the client" and cache-mutation
 * listener onto an already-created socket. Deliberately does NOT own the
 * connection lifecycle (connect/connect_error/the ready sequence) — that's
 * client orchestration (fetchSelf, guilds.fetchAll, resolving login()'s
 * promise, telling reconnects apart from first connects) and stays in
 * `BloumeChat.login()`. This class is purely the dispatch table.
 */
export class GatewayManager {
    private readonly reactionTracker = new ReactionDiffTracker();
    /** Private conversations already announced by `dmNew`. */
    private readonly knownDMs = new Set<string>();

    constructor(private readonly client: BloumeChat) {}

    /**
     * Resolves a reaction event's user from the client's cache, falling back
     * to a minimal `User` built from the name the reaction payload carries —
     * the full user object usually isn't cached unless the bot has already
     * seen this person elsewhere (a message, a member fetch, etc.).
     */
    private resolveReactionUser(userPublicId: string, userName: string | null): User {
        return this.client.users.cache.get(userPublicId) || new User(this.client, { publicId: userPublicId, name: userName });
    }

    /**
     * The real-time payloads for leave/kick/ban all identify the member by
     * the underlying user's publicId (not the member row's own id used by
     * `MemberManager.fetchAll`), so removal has to search by that instead of
     * a direct cache key lookup.
     */
    private removeMemberFromCache(serverPublicId: string, userPublicId: string): Member | undefined {
        for (const [key, member] of this.client.members.cache) {
            if (member.serverId === serverPublicId && member.user.id === userPublicId) {
                this.client.members.cache.delete(key);
                return member;
            }
        }
        return undefined;
    }

    /** The first message of a private conversation since the bot started. */
    private announceDM(data: { channelPublicId: string; serverPublicId?: string | null; author?: { publicId: string } }): void {
        if (data.serverPublicId || !data.author || data.author.publicId === this.client.user?.id || this.knownDMs.has(data.channelPublicId))
            return;
        this.knownDMs.add(data.channelPublicId);
        this.client.emit("dmNew", { publicId: data.channelPublicId, recipient: data.author });
    }

    attach(socket: Socket): void {
        const client = this.client;

        socket.on("disconnect", reason => client.emit("disconnect", reason));

        // ── Messages ──────────────────────────────────────────────────
        socket.on("message:new", data => {
            const message = new Message(client, data);
            this.announceDM(data);
            client.emit("messageCreate", message);
            client.emit("message", message);
        });
        socket.on("interaction:create", (data: InteractionPayload) => client.emit("interactionCreate", createInteraction(client, data)));
        forwardEvents(client, socket);
        socket.on("message:updated", data => client.emit("messageUpdate", data));
        socket.on("message:deleted", data => {
            client.emit("messageDelete", data);
            this.reactionTracker.clear(data?.publicId);
        });
        socket.on("message:reaction", (data: { messagePublicId: string; reactions: ReactionSnapshotEntry[] }) => {
            const { added, removed } = this.reactionTracker.diff(data.messagePublicId, data.reactions || []);
            for (const delta of added) {
                client.emit(
                    "messageReactionAdd",
                    delta.info,
                    this.resolveReactionUser(delta.userPublicId, delta.userName),
                    data.messagePublicId
                );
            }
            for (const delta of removed) {
                client.emit(
                    "messageReactionRemove",
                    delta.info,
                    this.resolveReactionUser(delta.userPublicId, delta.userName),
                    data.messagePublicId
                );
            }
        });
        socket.on("message:reaction_clear", data => {
            client.emit("messageReactionRemoveAll", data);
            this.reactionTracker.clear(data?.messagePublicId);
        });
        socket.on("message:pinned", data => client.emit("messagePin", data));

        // ── Guilds ────────────────────────────────────────────────────
        socket.on("server:joined", data => {
            const guild = new Guild(client, data);
            client.guilds.cache.set(guild.id, guild);
            client.emit("guildCreate", guild);
        });
        socket.on("server:updated", data => {
            const guild = client.guilds.cache.get(data.serverPublicId);
            if (guild) {
                guild.name = data.name ?? guild.name;
                guild.icon = data.imageUrl ?? guild.icon;
            }
            client.emit("guildUpdate", guild ?? data);
        });
        socket.on("server:deleted", data => {
            const guild = client.guilds.cache.get(data.serverPublicId);
            client.guilds.cache.delete(data.serverPublicId);
            client.emit("guildDelete", guild ?? data);
        });
        socket.on("server:member_add", data => {
            const member = new Member(client, { ...data.member, serverPublicId: data.serverPublicId });
            client.members.cache.set(member.id, member);
            client.emit("guildMemberAdd", member);
        });
        socket.on("server:member_remove", data => {
            const removed = this.removeMemberFromCache(data.serverPublicId, data.memberPublicId);
            client.emit("guildMemberRemove", removed ?? data);
        });
        socket.on("server:member_removed", data => {
            const removed = this.removeMemberFromCache(data.serverPublicId, data.memberPublicId);
            client.emit("guildMemberRemove", removed ?? data);
            // The server reuses this single event for both kicks and bans,
            // distinguished only by `reason` — surface bans as their own
            // event so bot authors don't have to string-match `reason` themselves.
            if (data?.reason === "banned") client.emit("guildBanAdd", data);
        });
        socket.on("server:member_update", data => {
            // The payload only carries the ids, not the changed fields — refetch
            // to get the new roles/nickname and keep client.members.cache correct.
            client.members
                .fetch(data.serverPublicId, data.memberPublicId)
                .then(member => client.emit("guildMemberUpdate", member))
                .catch(() => client.emit("guildMemberUpdate", data));
        });
        socket.on("server:ban_revoked", data => client.emit("guildBanRemove", data));
        socket.on("server:you_removed", data => {
            const guild = client.guilds.cache.get(data.serverPublicId);
            client.guilds.cache.delete(data.serverPublicId);
            client.emit("guildDelete", guild ?? data);
        });
        socket.on("server:you_left", data => {
            const guild = client.guilds.cache.get(data.serverPublicId);
            client.guilds.cache.delete(data.serverPublicId);
            client.emit("guildDelete", guild ?? data);
        });
        socket.on("server:channels_updated", data => client.emit("guildChannelsUpdate", data));
        socket.on("server:categories_updated", data => client.emit("guildCategoriesUpdate", data));
        socket.on("server:role_create", data => {
            const guild = client.guilds.cache.get(data.serverPublicId);
            if (guild) {
                const role = new Role(client, data.role);
                guild.roles.cache.set(role.id, role);
                client.emit("roleCreate", role);
            }
        });
        socket.on("server:role_update", data => {
            const guild = client.guilds.cache.get(data.serverPublicId);
            if (guild) {
                const role = new Role(client, data.role);
                guild.roles.cache.set(role.id, role);
                client.emit("roleUpdate", role);
            }
        });
        socket.on("server:role_delete", data => {
            const guild = client.guilds.cache.get(data.serverPublicId);
            if (guild) {
                const role = guild.roles.cache.get(data.rolePublicId);
                guild.roles.cache.delete(data.rolePublicId);
                client.emit("roleDelete", role || data.rolePublicId);
            }
        });
        socket.on("server:roles_order_update", data => {
            const guild = client.guilds.cache.get(data.serverPublicId);
            if (guild && data.roles) {
                for (const r of data.roles) {
                    const cached = guild.roles.cache.get(r.publicId);
                    if (cached) {
                        cached.position = r.position;
                    }
                }
                client.emit("roleOrderUpdate", data);
            }
        });

        // ── Users / Presence ──────────────────────────────────────────
        socket.on("user:update", data => {
            const user = client.users.cache.get(data.userPublicId);
            if (user) {
                if (data.name !== undefined) user.username = data.name;
                if (data.tag !== undefined) user.tag = data.tag;
                if (data.image !== undefined) user.avatar = data.image;
            }
            client.emit("userUpdate", user ?? data);
        });
        socket.on("typing:start", data => client.emit("typingStart", data));
        socket.on("typing:stop", data => client.emit("typingStop", data));
        socket.on("presence:update", data => {
            const user = client.users.cache.get(data.userPublicId);
            if (user) user.status = data.status;
            client.emit("presenceUpdate", data);
        });

        // ── Activity (RPC) ────────────────────────────────────────────
        socket.on("activity:update", (data: ActivityUpdateData) => client.emit("activityUpdate", data));

        // ── Voice ─────────────────────────────────────────────────────
        // Note: `voice:signal` (raw WebRTC offer/answer/ICE relay) is deliberately
        // NOT forwarded here — it's wire protocol consumed directly by an active
        // VoiceConnection (see voice/VoiceConnection.ts), not a bot-facing event.
        socket.on("voice:state-update", data => {
            client.voiceStates._applySnapshot(data.channelPublicId, data.users || []);
            client.emit("voiceStateUpdate", data);
        });
        socket.on("voice:user-joined", data => {
            client.voiceStates._applySnapshot(data.channelPublicId, data.users || []);
            client.emit("voiceUserJoined", data);
        });
        socket.on("voice:user-left", data => {
            client.voiceStates._applySnapshot(data.channelPublicId, data.users || []);
            client.voiceStates._remove(data.userPublicId);
            client.emit("voiceStateUpdate", data);
            client.emit("voiceUserLeft", data);
        });
        socket.on("voice:user-state", data => {
            client.voiceStates._patch(data.userPublicId, data);
            client.emit("voiceUserState", data);
        });
        socket.on("voice:incoming-call", data => client.emit("voiceIncomingCall", data));
        socket.on("voice:call-cancelled", data => client.emit("voiceCallCancelled", data));
    }
}
