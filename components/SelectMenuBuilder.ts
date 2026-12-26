import type { SelectMenuPayload, SelectOption } from "./types";

/**
 * @example
 * new SelectMenuBuilder().setCustomId("colour").addOptions({ label: "Red", value: "red" }, { label: "Blue", value: "blue" })
 */
export class SelectMenuBuilder {
    private data: SelectMenuPayload = { type: "select", customId: "", minValues: 1, maxValues: 1, options: [] };

    constructor(data: Partial<Omit<SelectMenuPayload, "type">> = {}) {
        Object.assign(this.data, data, { options: [...(data.options ?? [])] });
    }

    setCustomId(customId: string): this {
        this.data.customId = customId;
        return this;
    }

    setPlaceholder(placeholder: string): this {
        this.data.placeholder = placeholder;
        return this;
    }

    addOptions(...options: SelectOption[]): this {
        this.data.options.push(...options);
        return this;
    }

    /** How many options can be chosen. */
    setRange(minValues: number, maxValues: number): this {
        this.data.minValues = minValues;
        this.data.maxValues = maxValues;
        return this;
    }

    setDisabled(disabled = true): this {
        this.data.disabled = disabled;
        return this;
    }

    toJSON(): SelectMenuPayload {
        return { ...this.data, options: this.data.options.map(option => ({ ...option })) };
    }
}
