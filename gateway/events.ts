import type { Socket } from "socket.io-client";
import type { BloumeChat } from "../bloumechat";
import type { ClientEvents } from "../types";

/** Events handed over exactly as the server sends them. */
const FORWARDED = {
    "message:bulk_deleted": "messageBulkDelete",
    "poll:updated": "pollUpdate",
    "server:emoji:created": "emojiCreate",
    "server:emoji:deleted": "emojiDelete",
    "server:events": "guildEventsUpdate",
    "server:sounds": "guildSoundsUpdate",
    "server:raid_alert": "guildRaidAlert",
    "server:raid_changed": "guildRaidUpdate",
    "voice:moved": "voiceMoved",
    "voice:soundboard": "voiceSoundboard",
    "forum:post-created": "forumPostCreate",
    "forum:post-updated": "forumPostUpdate",
    "forum:post-deleted": "forumPostDelete",
} as const satisfies Record<string, keyof ClientEvents>;

export function forwardEvents(client: BloumeChat, socket: Socket): void {
    for (const [event, name] of Object.entries(FORWARDED)) {
        socket.on(event, data => (client as { emit(name: string, data: unknown): boolean }).emit(name, data));
    }
}
