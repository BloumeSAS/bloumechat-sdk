/** Plain shapes of what a bot can put under a message. Same as the server's. */
export type ButtonStyle = "primary" | "secondary" | "success" | "danger" | "link";

export interface ButtonPayload {
    type: "button";
    style: ButtonStyle;
    label?: string;
    emoji?: string;
    /** Sent back when the button is pressed. Absent on a link. */
    customId?: string;
    url?: string;
    disabled?: boolean;
}

export interface SelectOption {
    label: string;
    value: string;
    description?: string;
    emoji?: string;
    default?: boolean;
}

export interface SelectMenuPayload {
    type: "select";
    customId: string;
    placeholder?: string;
    /** Default 1. */
    minValues?: number;
    /** Default 1. */
    maxValues?: number;
    options: SelectOption[];
    disabled?: boolean;
}

/** Up to 5 buttons, or one menu. A message has at most 5 rows. */
export interface ActionRowPayload {
    type: "row";
    components: Array<ButtonPayload | SelectMenuPayload>;
}

export interface TextInputPayload {
    customId: string;
    label: string;
    /** One line, or several. Default "short". */
    style?: "short" | "paragraph";
    placeholder?: string;
    /** Text already written. */
    value?: string;
    /** Default true. */
    required?: boolean;
    minLength?: number;
    maxLength?: number;
}

/** Form opened by a command or a click: 1 to 5 fields. */
export interface ModalPayload {
    customId: string;
    title: string;
    fields: TextInputPayload[];
}
