/**
 * Permission Flags (Bitmask)
 * We use BigInt because we might exceed 32 bits as the system grows.
 */
export const PermissionFlags = {
    // Server Permissions
    MANAGE_SERVER: 1n << 0n,
    MANAGE_ROLES: 1n << 1n,
    MANAGE_CHANNELS: 1n << 2n,
    VIEW_AUDIT_LOG: 1n << 3n, // Future-proofing
    MANAGE_INVITES: 1n << 4n,
    VIEW_MEMBERS: 1n << 5n,

    // Moderation Permissions
    KICK_MEMBERS: 1n << 6n,
    BAN_MEMBERS: 1n << 7n,
    MANAGE_MESSAGES: 1n << 8n, // Delete messages of others

    // Communication Permissions
    VIEW_CHANNELS: 1n << 9n,
    SEND_MESSAGES: 1n << 10n,
    UPLOAD_FILES: 1n << 11n,
    MENTION_EVERYONE: 1n << 12n,

    // Voice Permissions
    CONNECT: 1n << 13n,
    SPEAK: 1n << 14n,
    MUTE_MEMBERS: 1n << 15n,
    DEAFEN_MEMBERS: 1n << 16n,
    MOVE_MEMBERS: 1n << 17n,

    // Additional Chat Permissions
    PIN_MESSAGE: 1n << 18n,
    ADD_REACTION: 1n << 19n,
    EMBED_LINKS: 1n << 22n,
    USE_EXTERNAL_EMOJIS: 1n << 23n,
    /** Kept for stored values; hidden from the settings until stickers exist. */
    USE_EXTERNAL_STICKERS: 1n << 24n,
    SEND_VOICE_MESSAGES: 1n << 25n,

    // Identity Permissions
    CHANGE_NICKNAME: 1n << 26n,
    MANAGE_NICKNAMES: 1n << 27n,

    // Integrations
    MANAGE_WEBHOOKS: 1n << 28n,

    // Administrator (Bypasses all checks)
    ADMINISTRATOR: 1n << 31n,

    // App Management
    MANAGE_APPLICATIONS: 1n << 20n,

    // Invites
    CREATE_INVITE: 1n << 21n,

    // Forum channels — starting a new post is separated from SEND_MESSAGES
    // (which still governs replying within an existing post's thread), same
    // distinction Discord Forum channels make.
    CREATE_POSTS: 1n << 29n,

    CREATE_POLLS: 1n << 30n,

    /** Use the "/" commands of the applications. */
    USE_APPLICATION_COMMANDS: 1n << 32n,
} as const;

export type PermissionFlag = (typeof PermissionFlags)[keyof typeof PermissionFlags];

/**
 * Common permission sets
 */
export const DEFAULT_PERMISSIONS =
    PermissionFlags.VIEW_CHANNELS |
    PermissionFlags.VIEW_MEMBERS |
    PermissionFlags.SEND_MESSAGES |
    PermissionFlags.UPLOAD_FILES |
    PermissionFlags.ADD_REACTION |
    PermissionFlags.CONNECT |
    PermissionFlags.SPEAK |
    PermissionFlags.CREATE_INVITE |
    PermissionFlags.EMBED_LINKS |
    PermissionFlags.USE_EXTERNAL_EMOJIS |
    PermissionFlags.USE_EXTERNAL_STICKERS |
    PermissionFlags.SEND_VOICE_MESSAGES |
    PermissionFlags.CREATE_POLLS |
    PermissionFlags.USE_APPLICATION_COMMANDS |
    PermissionFlags.CHANGE_NICKNAME;

export const ALL_PERMISSIONS = Object.values(PermissionFlags).reduce((acc, curr) => acc | curr, 0n);
