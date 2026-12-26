import type { CommandOptionData, SlashCommandData } from "./types";

/**
 * @example
 * new SlashCommandBuilder()
 *     .setName("ban")
 *     .setDescription("Ban a member")
 *     .addOption({ name: "member", description: "Who", type: "user", required: true })
 *     .setRequiredPermissions(PermissionFlags.BAN_MEMBERS)
 */
export class SlashCommandBuilder {
    private data: SlashCommandData & { options: CommandOptionData[] } = { name: "", description: "", options: [] };

    setName(name: string): this {
        this.data.name = name;
        return this;
    }

    setDescription(description: string): this {
        this.data.description = description;
        return this;
    }

    addOption(option: CommandOptionData): this {
        this.data.options.push(option);
        return this;
    }

    setRequiredPermissions(permissions: bigint): this {
        this.data.requiredPermissions = permissions;
        return this;
    }

    setDMAllowed(allowed: boolean): this {
        this.data.dmAllowed = allowed;
        return this;
    }

    toJSON(): SlashCommandData {
        return { ...this.data, options: [...this.data.options] };
    }
}
