import type { Message } from "./structures/Message";
import type { Role } from "./structures/Role";
import type { Guild } from "./structures/Guild";
import type { Member } from "./structures/Member";
import type { User } from "./structures/User";
import type { Interaction } from "./interactions/Interaction";
import type { ActionRowPayload } from "./components/types";
import type { PollDTO } from "./structures/dto";
import type { ReactionInfo } from "./gateway/ReactionDiffTracker";
import type {
    VoiceIncomingCallData,
    VoiceCallCancelledData,
    VoiceUser,
    VoiceUserJoinedData,
    VoiceUserStateData,
    VoiceUsersSnapshot,
} from "./voice/types";

export type {
    VoiceUser,
    VoiceStateUpdate,
    VoiceUserJoinedData,
    VoiceUserLeftData,
    VoiceUserStateData,
    VoiceUsersSnapshot,
    VoiceIncomingCallData,
    VoiceCallCancelledData,
    VoiceJoinOptions,
    PlayOptions,
    AudioResource,
    VoiceConnectionState,
} from "./voice/types";
export type { ReactionInfo } from "./gateway/ReactionDiffTracker";

export interface ActivityData {
    type: "using" | "browsing" | "listening" | "playing";
    name: string;
    details?: string;
    startedAt?: number;
}

export interface PresenceData {
    status?: "online" | "idle" | "dnd" | "invisible";
    activity?: ActivityData | null;
}

export interface ActivityUpdateData {
    userPublicId: string;
    activity: (ActivityData & { startedAt: number }) | null;
}

export interface MessageUpdateData {
    publicId: string;
    channelPublicId: string;
    content: string;
    updatedAt: string;
    editedAt?: string | null;
    embeds?: Array<Record<string, unknown>>;
    components?: ActionRowPayload[];
    [key: string]: any;
}

export interface MessageDeleteData {
    publicId: string;
    channelPublicId: string;
    [key: string]: any;
}

export interface PresenceUpdateData {
    userPublicId: string;
    status: string;
    [key: string]: any;
}

/**
 * Every event the client can emit, keyed by name, with the exact argument
 * tuple each listener receives. Consumers get full autocomplete + type
 * checking on `client.on(...)` instead of `data: any` everywhere.
 */
export interface ClientEvents {
    ready: [];
    reconnect: [];
    disconnect: [reason: string];
    error: [error: Error];

    message: [message: Message];
    messageCreate: [message: Message];
    messageUpdate: [data: MessageUpdateData];
    messageDelete: [data: MessageDeleteData];
    /** Several messages were deleted at once. */
    messageBulkDelete: [data: { channelPublicId: string; messagePublicIds: string[] }];
    /** Someone voted, or the poll was closed. */
    pollUpdate: [data: { messagePublicId: string; channelPublicId: string; poll: PollDTO }];

    /** A person used a "/" command, a button, a menu or a form of the bot. Answer within 3 seconds. */
    interactionCreate: [interaction: Interaction];
    /** Fired once per user who added `reaction.emoji` to a message (diffed from the server's full reaction-list snapshot — see `ReactionDiffTracker`). */
    messageReactionAdd: [reaction: ReactionInfo, user: User, messagePublicId: string];
    /** Fired once per user who removed `reaction.emoji` from a message. */
    messageReactionRemove: [reaction: ReactionInfo, user: User, messagePublicId: string];
    messageReactionRemoveAll: [data: any];
    messagePin: [data: any];

    /** Fired when the bot is added to a new server (via `server:joined`) — the guild is already in `client.guilds.cache` by the time this fires. */
    guildCreate: [guild: Guild];
    guildUpdate: [data: any];
    guildDelete: [data: any];
    /** Fired when a member joins — `client.members.cache` is already updated by the time this fires. */
    guildMemberAdd: [member: Member];
    /** Fired when a member leaves, is kicked, or is banned — `client.members.cache` has already had the entry removed by the time this fires. */
    guildMemberRemove: [data: any];
    /** Fired when a member's roles/nickname change (via `server:member_update`). */
    guildMemberUpdate: [data: any];
    /** Fired when a member is banned — derived from `server:member_removed` with `reason: "banned"`. */
    guildBanAdd: [data: any];
    /** Fired when a ban is lifted (via `server:ban_revoked`). */
    guildBanRemove: [data: any];
    guildChannelsUpdate: [data: any];
    guildCategoriesUpdate: [data: any];
    emojiCreate: [data: { serverPublicId: string; emoji: { publicId: string; name: string; imageUrl: string; isAnimated: boolean } }];
    emojiDelete: [data: { serverPublicId: string; emojiPublicId: string }];
    /** The planned events of a server changed. */
    guildEventsUpdate: [data: { serverPublicId: string }];
    /** The soundboard of a server changed. */
    guildSoundsUpdate: [data: Record<string, unknown>];
    /** Many people joined in a short time (only sent to bots that can act on it). */
    guildRaidAlert: [data: { serverPublicId: string; serverName: string; count: number; locked: boolean }];
    /** The raid protection of a server was turned on or off. */
    guildRaidUpdate: [data: { serverPublicId: string }];

    forumPostCreate: [data: any];
    forumPostUpdate: [data: { publicId: string; channelPublicId: string; isPinned: boolean; isLocked: boolean }];
    forumPostDelete: [data: { publicId: string; channelPublicId: string }];

    roleCreate: [role: Role];
    roleUpdate: [role: Role];
    roleDelete: [role: Role | string];
    roleOrderUpdate: [data: any];

    userUpdate: [data: any];
    typingStart: [data: any];
    typingStop: [data: any];
    presenceUpdate: [data: PresenceUpdateData];
    activityUpdate: [data: ActivityUpdateData];

    /** Bulk voice-room snapshot (fired on join and on `server:voice-states` replies). */
    voiceStateUpdate: [data: VoiceUsersSnapshot];
    /** Fired when any user (including the bot itself) joins a voice channel. */
    voiceUserJoined: [data: VoiceUserJoinedData];
    /** Fired when any user leaves a voice channel — also fired (as `voiceStateUpdate`-shaped data) for backwards compatibility. */
    voiceUserLeft: [data: { channelPublicId: string; userPublicId: string; users: VoiceUser[] }];
    /** Fired when a participant's mute/deafen/speaking/streaming state changes. */
    voiceUserState: [data: VoiceUserStateData];
    /** Fired when the bot receives an incoming DM/channel voice call. */
    voiceIncomingCall: [data: VoiceIncomingCallData];
    /** Fired when an incoming call is cancelled before being answered. */
    voiceCallCancelled: [data: VoiceCallCancelledData];

    /** The bot was moved to another voice channel, or taken out of it (null). */
    voiceMoved: [data: { channelPublicId: string | null; reason: string }];
    /** Someone played a sound in the voice channel of the bot. */
    voiceSoundboard: [data: { channelPublicId: string; userPublicId: string; [key: string]: unknown }];

    /** First message of a private conversation since the bot started. */
    dmNew: [data: any];
}
