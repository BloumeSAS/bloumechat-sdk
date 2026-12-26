import type { ButtonBuilder } from "./ButtonBuilder";
import type { SelectMenuBuilder } from "./SelectMenuBuilder";
import type { ActionRowPayload, ButtonPayload, SelectMenuPayload } from "./types";

export type RowComponent = ButtonBuilder | SelectMenuBuilder | ButtonPayload | SelectMenuPayload;

/** One line under a message: up to 5 buttons, or one menu. */
export class ActionRowBuilder {
    private readonly components: RowComponent[];

    constructor(...components: RowComponent[]) {
        this.components = components;
    }

    addComponents(...components: RowComponent[]): this {
        this.components.push(...components);
        return this;
    }

    toJSON(): ActionRowPayload {
        return { type: "row", components: this.components.map(component => ("toJSON" in component ? component.toJSON() : component)) };
    }
}
