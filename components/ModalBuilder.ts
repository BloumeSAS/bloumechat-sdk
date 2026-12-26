import type { ModalPayload, TextInputPayload } from "./types";

/**
 * @example
 * new ModalBuilder().setCustomId("report").setTitle("Report a bug").addFields({ customId: "text", label: "What happened?", style: "paragraph" })
 */
export class ModalBuilder {
    private data: ModalPayload = { customId: "", title: "", fields: [] };

    constructor(data: Partial<ModalPayload> = {}) {
        Object.assign(this.data, data, { fields: [...(data.fields ?? [])] });
    }

    setCustomId(customId: string): this {
        this.data.customId = customId;
        return this;
    }

    setTitle(title: string): this {
        this.data.title = title;
        return this;
    }

    addFields(...fields: TextInputPayload[]): this {
        this.data.fields.push(...fields);
        return this;
    }

    toJSON(): ModalPayload {
        return { ...this.data, fields: this.data.fields.map(field => ({ ...field })) };
    }
}
