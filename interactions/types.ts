import type { ActionRowPayload } from "../components/types";
import type { CommandOptionType } from "../commands/types";
import type { EmbedPayload } from "../structures/EmbedBuilder";
import type { MessageEditOptions } from "../util/messageBody";
import type { FileInput } from "../util/uploadFile";

export interface InteractionReplyOptions extends MessageEditOptions {
    /** Only the person who acted sees the answer. It disappears when they close the app. */
    ephemeral?: boolean;
    /** Not possible on an ephemeral answer. */
    files?: FileInput[];
}

export interface ResolvedOption {
    publicId: string;
    name: string;
    [key: string]: unknown;
}

export interface InteractionOption {
    name: string;
    type: CommandOptionType;
    value: string | number | boolean;
    /** Details of the person, channel or role. */
    resolved?: ResolvedOption;
}

/** Message whose button, menu or form was used. */
export interface InteractionMessage {
    id: string;
    content: string;
    embeds: EmbedPayload[];
    components: ActionRowPayload[];
    isEphemeral: boolean;
}

/** `interaction:create` as the server sends it. */
export interface InteractionPayload {
    token: string;
    type: "command" | "component" | "modal";
    channelPublicId: string;
    serverPublicId: string | null;
    user: { publicId: string; name: string; tag: string; image: string | null; permissions: string };
    expiresAt: string | number;
    command?: { publicId: string; name: string; options: InteractionOption[] };
    component?: { type: "button" | "select"; customId: string; values: string[] };
    message?: Omit<InteractionMessage, "id"> & { publicId: string };
    modal?: { customId: string; fields: Record<string, string> };
}
