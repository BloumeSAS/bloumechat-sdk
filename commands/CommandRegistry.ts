import type { BloumeChat } from "../bloumechat";
import { Collection } from "../util/Collection";
import type { Command } from "../util/loadCommands";
import type { SlashCommandBuilder } from "./SlashCommandBuilder";
import type { RegisteredCommand, SlashCommandData } from "./types";

const PATH = "/developers/applications/@me/commands";

const fromApi = (data: any): RegisteredCommand => ({
    id: data.publicId,
    name: data.name,
    description: data.description,
    options: data.options ?? [],
    requiredPermissions: BigInt(data.requiredPermissions ?? 0),
    dmAllowed: data.dmAllowed ?? true,
});

/**
 * `client.commands`: the text commands loaded by `loadCommands()` (this is their
 * collection), and the registration of the "/" commands.
 */
export class CommandRegistry extends Collection<string, Command> {
    // Private fields: never printed nor serialized with the client.
    #client: BloumeChat;
    #slash = new Map<string, SlashCommandData>();
    #sync: Promise<RegisteredCommand[]> | null = null;

    constructor(client: BloumeChat) {
        super();
        this.#client = client;
    }

    /**
     * Declares one or several "/" commands. Before `login()` they are kept and sent
     * during the connection; afterwards the promise waits for BloumeChat's answer.
     *
     * The code decides: the commands of the bot become exactly the ones registered since
     * it started, so a command removed from the code disappears from the chat.
     *
     * @example
     * client.commands.register({ name: "help", description: "Shows the help" });
     */
    async register(...commands: Array<SlashCommandData | SlashCommandBuilder>): Promise<void> {
        for (const command of commands) {
            const data = "toJSON" in command ? command.toJSON() : command;
            this.#slash.set(data.name, data);
        }
        if (this.#client.readyAt) await this.sync();
    }

    /** Removes a "/" command. */
    async unregister(name: string): Promise<void> {
        this.#slash.delete(name);
        if (this.#client.readyAt) await this.sync();
    }

    /** Commands of the bot as BloumeChat knows them. */
    async fetchRegistered(): Promise<RegisteredCommand[]> {
        return ((await this.#client.apiCall(PATH)) as unknown[]).map(fromApi);
    }

    /** @internal Sends the list during `login()`, when the bot declares commands. */
    async _syncOnLogin(): Promise<void> {
        if (this.#slash.size > 0) await this.sync();
    }

    /** Several `register()` in a row are sent together. */
    private sync(): Promise<RegisteredCommand[]> {
        this.#sync ??= Promise.resolve().then(async () => {
            this.#sync = null;
            const list = [...this.#slash.values()].map(command => ({
                ...command,
                requiredPermissions: (command.requiredPermissions ?? 0n).toString(),
            }));
            return ((await this.#client.apiCall(PATH, { method: "PUT", body: JSON.stringify(list) })) as unknown[]).map(fromApi);
        });
        return this.#sync;
    }
}
