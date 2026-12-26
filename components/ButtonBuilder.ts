import type { ButtonPayload, ButtonStyle } from "./types";

/**
 * @example
 * new ButtonBuilder().setCustomId("yes").setLabel("Yes").setStyle("success")
 * new ButtonBuilder().setLabel("Website").setURL("https://bloumechat.com")
 */
export class ButtonBuilder {
    private data: ButtonPayload = { type: "button", style: "secondary" };

    constructor(data: Partial<Omit<ButtonPayload, "type">> = {}) {
        Object.assign(this.data, data);
    }

    setCustomId(customId: string): this {
        this.data.customId = customId;
        return this;
    }

    setLabel(label: string): this {
        this.data.label = label;
        return this;
    }

    setEmoji(emoji: string): this {
        this.data.emoji = emoji;
        return this;
    }

    setStyle(style: ButtonStyle): this {
        this.data.style = style;
        return this;
    }

    /** Makes the button a link: it opens the page and sends nothing to the bot. */
    setURL(url: string): this {
        this.data.url = url;
        this.data.style = "link";
        return this;
    }

    setDisabled(disabled = true): this {
        this.data.disabled = disabled;
        return this;
    }

    toJSON(): ButtonPayload {
        return { ...this.data };
    }
}
