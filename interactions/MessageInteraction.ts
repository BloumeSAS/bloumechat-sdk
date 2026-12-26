import type { BloumeChat } from "../bloumechat";
import type { EmbedBuilder } from "../structures/EmbedBuilder";
import { toMessageBody, type MessageEditOptions } from "../util/messageBody";
import { Interaction } from "./Interaction";
import type { InteractionMessage, InteractionPayload } from "./types";

/** Interaction that comes from a message of the bot, which it can change directly. */
export abstract class MessageInteraction extends Interaction {
    /** The message that was used. Null for a form opened by a command. */
    public readonly message: InteractionMessage | null;

    constructor(client: BloumeChat, data: InteractionPayload) {
        super(client, data);
        const message = data.message;
        this.message = message
            ? {
                  id: message.publicId,
                  content: message.content,
                  embeds: message.embeds ?? [],
                  components: message.components ?? [],
                  isEphemeral: message.isEphemeral,
              }
            : null;
    }

    /** Changes the message that was used, instead of sending another one. */
    async update(options: string | EmbedBuilder | MessageEditOptions): Promise<void> {
        await this.first("update", toMessageBody(options));
    }

    /** Accepts the action without showing anything. `editReply()` then changes the message that was used. */
    async deferUpdate(): Promise<void> {
        await this.first("defer_update");
    }
}
