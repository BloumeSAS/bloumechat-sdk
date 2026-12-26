import type { BloumeChat } from "../bloumechat";
import { MessageInteraction } from "./MessageInteraction";
import type { InteractionPayload } from "./types";

/** A person sent a form opened with `showModal()`. */
export class ModalInteraction extends MessageInteraction {
    public readonly customId: string;
    /** Answers, by `customId` of the field. */
    public readonly fields: Readonly<Record<string, string>>;

    constructor(client: BloumeChat, data: InteractionPayload) {
        super(client, data);
        this.customId = data.modal?.customId ?? "";
        this.fields = data.modal?.fields ?? {};
    }

    /** Answer to a field, "" when it was left empty. */
    getField(customId: string): string {
        return this.fields[customId] ?? "";
    }
}
