import type { BloumeChat } from "../bloumechat";
import { CommandInteraction } from "./CommandInteraction";
import { ButtonInteraction, SelectInteraction } from "./ComponentInteraction";
import type { Interaction } from "./Interaction";
import { ModalInteraction } from "./ModalInteraction";
import type { InteractionPayload } from "./types";

/** The class that suits what the person did. */
export function createInteraction(client: BloumeChat, data: InteractionPayload): Interaction {
    if (data.type === "command") return new CommandInteraction(client, data);
    if (data.type === "modal") return new ModalInteraction(client, data);
    return data.component?.type === "select" ? new SelectInteraction(client, data) : new ButtonInteraction(client, data);
}
