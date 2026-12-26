import type { InteractionOption, ResolvedOption } from "./types";

/** Values given to a "/" command. An option left empty is null. */
export class CommandOptions {
    constructor(private readonly options: InteractionOption[]) {}

    get(name: string): InteractionOption | undefined {
        return this.options.find(option => option.name === name);
    }

    getString(name: string): string | null {
        const value = this.get(name)?.value;
        return typeof value === "string" ? value : null;
    }

    /** Value of an "integer" or "number" option. */
    getNumber(name: string): number | null {
        const value = this.get(name)?.value;
        return typeof value === "number" ? value : null;
    }

    getBoolean(name: string): boolean | null {
        const value = this.get(name)?.value;
        return typeof value === "boolean" ? value : null;
    }

    getUser(name: string): (ResolvedOption & { id: string }) | null {
        return this.resolved(name, "user");
    }

    getChannel(name: string): (ResolvedOption & { id: string }) | null {
        return this.resolved(name, "channel");
    }

    getRole(name: string): (ResolvedOption & { id: string }) | null {
        return this.resolved(name, "role");
    }

    private resolved(name: string, type: InteractionOption["type"]): (ResolvedOption & { id: string }) | null {
        const option = this.get(name);
        return option?.type === type && option.resolved ? { ...option.resolved, id: String(option.value) } : null;
    }
}
