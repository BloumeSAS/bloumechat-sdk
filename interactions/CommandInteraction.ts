import type { BloumeChat } from "../bloumechat";
import { CommandOptions } from "./CommandOptions";
import { Interaction } from "./Interaction";
import type { InteractionPayload } from "./types";

/** A person used a "/" command of the bot. */
export class CommandInteraction extends Interaction {
    public readonly commandId: string;
    public readonly commandName: string;
    public readonly options: CommandOptions;

    constructor(client: BloumeChat, data: InteractionPayload) {
        super(client, data);
        this.commandId = data.command?.publicId ?? "";
        this.commandName = data.command?.name ?? "";
        this.options = new CommandOptions(data.command?.options ?? []);
    }
}
