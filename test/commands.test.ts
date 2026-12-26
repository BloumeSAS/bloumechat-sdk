import { describe, expect, it, vi } from "vitest";
import { BloumeChat } from "../bloumechat";
import { SlashCommandBuilder } from "../commands";
import { PermissionFlags } from "../util/Permissions";

function setup(isReady: boolean) {
    const client = new BloumeChat();
    const apiCall = vi.spyOn(client, "apiCall").mockResolvedValue([]);
    if (isReady) client.readyAt = new Date();
    const sent = () => apiCall.mock.calls.map(([, options]) => JSON.parse(String(options?.body)));
    return { client, apiCall, sent };
}

describe("client.commands", () => {
    it("keeps what is declared before login and sends it during the connection", async () => {
        const { client, apiCall, sent } = setup(false);
        await client.commands.register({ name: "help", description: "Help" });
        expect(apiCall).not.toHaveBeenCalled();
        await client.commands._syncOnLogin();
        expect(apiCall).toHaveBeenCalledWith("/developers/applications/@me/commands", expect.objectContaining({ method: "PUT" }));
        expect(sent()[0]).toEqual([{ name: "help", description: "Help", requiredPermissions: "0" }]);
    });

    it("sends several registrations together, and writes permissions as text", async () => {
        const { client, sent } = setup(true);
        const ban = new SlashCommandBuilder().setName("ban").setDescription("Ban").setRequiredPermissions(PermissionFlags.BAN_MEMBERS);
        await Promise.all([client.commands.register({ name: "help", description: "Help" }), client.commands.register(ban)]);
        expect(sent()).toHaveLength(1);
        expect(sent()[0].map((command: any) => [command.name, command.requiredPermissions])).toEqual([
            ["help", "0"],
            ["ban", "128"],
        ]);
        await client.commands.unregister("ban");
        expect(sent()[1]).toHaveLength(1);
    });

    it("leaves the commands alone when the bot declares none", async () => {
        const { client, apiCall } = setup(false);
        await client.commands._syncOnLogin();
        expect(apiCall).not.toHaveBeenCalled();
    });

    it("is still the collection of text commands, and keeps the client printable", () => {
        const { client } = setup(false);
        client.commands.set("ping", { name: "ping", execute: () => undefined });
        expect(client.commands.get("ping")?.name).toBe("ping");
        expect(client.commands.filter(() => true).size).toBe(1);
        expect(() => JSON.stringify(client)).not.toThrow();
        expect(() => JSON.stringify(client.commands)).not.toThrow();
    });
});
