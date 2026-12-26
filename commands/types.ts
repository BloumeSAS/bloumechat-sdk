export type CommandOptionType = "string" | "integer" | "number" | "boolean" | "user" | "channel" | "role";

export interface CommandOptionData {
    /** 1 to 32 lower case letters, digits, "-" or "_". */
    name: string;
    description: string;
    type: CommandOptionType;
    /** Required options come first. Default false. */
    required?: boolean;
    /** The person picks one of these (string, integer and number options). */
    choices?: Array<{ name: string; value: string | number }>;
    minValue?: number;
    maxValue?: number;
    minLength?: number;
    maxLength?: number;
}

/** A "/" command to register. */
export interface SlashCommandData {
    /** 1 to 32 lower case letters, digits, "-" or "_". */
    name: string;
    description: string;
    options?: CommandOptionData[];
    /** Permissions a person needs to see and use it (for example `PermissionFlags.BAN_MEMBERS`). */
    requiredPermissions?: bigint;
    /** Usable in private messages with the bot. Default true. */
    dmAllowed?: boolean;
}

/** A command as BloumeChat keeps it. */
export interface RegisteredCommand extends Required<Omit<SlashCommandData, "requiredPermissions">> {
    id: string;
    requiredPermissions: bigint;
}
