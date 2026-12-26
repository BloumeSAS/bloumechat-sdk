import type { BloumeChat } from "../bloumechat";
import { MessageInteraction } from "./MessageInteraction";
import type { InteractionPayload } from "./types";

/** A person pressed a button or chose in a menu. */
export abstract class ComponentInteraction extends MessageInteraction {
    public readonly customId: string;
    public abstract readonly componentType: "button" | "select";

    constructor(client: BloumeChat, data: InteractionPayload) {
        super(client, data);
        this.customId = data.component?.customId ?? "";
    }
}

export class ButtonInteraction extends ComponentInteraction {
    public readonly componentType = "button" as const;
}

export class SelectInteraction extends ComponentInteraction {
    public readonly componentType = "select" as const;
    /** Values of the chosen options. */
    public readonly values: string[];

    constructor(client: BloumeChat, data: InteractionPayload) {
        super(client, data);
        this.values = data.component?.values ?? [];
    }
}
