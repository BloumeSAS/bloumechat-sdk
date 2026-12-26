import type { ActionRowBuilder } from "../components/ActionRowBuilder";
import type { ActionRowPayload } from "../components/types";
import { EmbedBuilder, type EmbedPayload } from "../structures/EmbedBuilder";
import type { FileInput } from "./uploadFile";

export type EmbedInput = EmbedBuilder | EmbedPayload | Record<string, unknown>;
export type RowInput = ActionRowBuilder | ActionRowPayload;

/** What can be changed in a message. What is left out stays as it is. */
export interface MessageEditOptions {
    content?: string;
    embeds?: EmbedInput[];
    /** Rows of buttons and menus. An empty list removes them. */
    components?: RowInput[];
}

export interface PollOptions {
    question: string;
    /** 2 to 10 different answers. */
    options: string[];
    allowMultiple?: boolean;
    /** Hides who voted for what. */
    isAnonymous?: boolean;
    /** How long people can vote. Default 24. */
    hours?: number;
}

export interface MessageSendOptions extends MessageEditOptions {
    replyToId?: string;
    /** Files from the disk (their path) or from memory. */
    files?: FileInput[];
    poll?: PollOptions;
}

export interface MessageBody {
    content?: string;
    embeds?: Array<EmbedPayload | Record<string, unknown>>;
    components?: ActionRowPayload[];
}

/** Text, an embed or full options, in the shape the server reads. */
export function toMessageBody(input: string | EmbedBuilder | MessageEditOptions): MessageBody {
    if (typeof input === "string") return { content: input };
    if (input instanceof EmbedBuilder) return { embeds: [input.toJSON()] };
    return {
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(input.embeds
            ? { embeds: input.embeds.map(embed => (embed instanceof EmbedBuilder ? embed.toJSON() : (embed as EmbedPayload))) }
            : {}),
        ...(input.components ? { components: input.components.map(row => ("toJSON" in row ? row.toJSON() : row)) } : {}),
    };
}

/** A poll with the usual choices filled in. */
export function toPoll(poll: PollOptions): Required<PollOptions> {
    return {
        question: poll.question,
        options: poll.options,
        allowMultiple: poll.allowMultiple ?? false,
        isAnonymous: poll.isAnonymous ?? false,
        hours: poll.hours ?? 24,
    };
}
