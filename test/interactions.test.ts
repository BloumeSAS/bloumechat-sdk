import { describe, expect, it, vi } from "vitest";
import { ActionRowBuilder, ButtonBuilder, ModalBuilder, SelectMenuBuilder } from "../components";
import type { BloumeChat } from "../bloumechat";
import { BloumeChatGatewayError } from "../errors";
import { createInteraction } from "../interactions/createInteraction";
import type { Interaction } from "../interactions";
import type { InteractionPayload } from "../interactions/types";
import { Collection } from "../util/Collection";
import { PermissionFlags } from "../util/Permissions";

function setup(answer: object = { ok: true, messagePublicId: "msg_9" }) {
    const emit = vi.fn((_event: string, _data: any, ack: (result: object) => void) => ack(answer));
    const client = {
        users: { cache: new Collection() },
        guilds: { cache: new Collection() },
        channels: { cache: new Collection() },
        getSocket: () => ({ emit }),
        uploadFile: vi.fn(async () => "https://cdn.test/a.png"),
    } as unknown as BloumeChat;
    return { client, emit, sent: () => emit.mock.calls.map(([, data]) => data) };
}

const payload = (extra: Partial<InteractionPayload>): InteractionPayload => ({
    token: "secret",
    type: "command",
    channelPublicId: "chan_1",
    serverPublicId: "server_1",
    user: { publicId: "user_1", name: "Alice", tag: "0001", image: null, permissions: PermissionFlags.BAN_MEMBERS.toString() },
    expiresAt: Date.now() + 1000,
    ...extra,
});

describe("interactions", () => {
    it("reads the options of a command and answers it", async () => {
        const { client, sent } = setup();
        const i = createInteraction(
            client,
            payload({
                command: {
                    publicId: "cmd_1",
                    name: "ban",
                    options: [
                        { name: "member", type: "user", value: "user_2", resolved: { publicId: "user_2", name: "Bob" } },
                        { name: "days", type: "integer", value: 0 },
                        { name: "quiet", type: "boolean", value: false },
                    ],
                },
            })
        );
        if (!i.isCommand("ban")) throw new Error("not a ban command");
        const other: Interaction = i;
        expect([other.isButton(), other.isSelect(), other.isModal(), createInteraction(client, payload({})).isCommand("help")]).toEqual([
            false,
            false,
            false,
            false,
        ]);
        expect(i.options.getUser("member")).toMatchObject({ id: "user_2", name: "Bob" });
        expect([i.options.getNumber("days"), i.options.getBoolean("quiet"), i.options.getString("reason")]).toEqual([0, false, null]);
        expect([i.hasPermission(PermissionFlags.BAN_MEMBERS), i.hasPermission(PermissionFlags.KICK_MEMBERS)]).toEqual([true, false]);

        await expect(i.reply({ content: "Done", ephemeral: true })).resolves.toBe("msg_9");
        expect(i.answered).toBe(true);
        expect(sent()[0]).toEqual({ token: "secret", action: "reply", data: { content: "Done", ephemeral: true } });
    });

    it("updates the message of a button and never prints the token", async () => {
        const { client, sent } = setup();
        const message = { publicId: "msg_1", content: "Vote", embeds: [], components: [], isEphemeral: false };
        const i = createInteraction(
            client,
            payload({ type: "component", component: { type: "button", customId: "yes", values: [] }, message })
        );
        if (!i.isButton("yes")) throw new Error("not the button");
        const row = new ActionRowBuilder(new ButtonBuilder({ customId: "yes" }).setLabel("Yes").setDisabled());
        await i.update({ content: "Thanks", components: [row] });
        expect(i.message?.id).toBe("msg_1");
        expect(sent()[0]).toMatchObject({
            action: "update",
            data: { content: "Thanks", components: [{ type: "row", components: [{ customId: "yes", disabled: true }] }] },
        });
        expect(i.channel.id).toBe(i.channelId);
        expect(JSON.stringify(i)).not.toContain("secret");
    });

    it("gives the values of a menu and the answers of a form", async () => {
        const { client, sent } = setup();
        const menu = createInteraction(
            client,
            payload({ type: "component", component: { type: "select", customId: "colour", values: ["red"] } })
        );
        expect(menu.isSelect("colour") && menu.values).toEqual(["red"]);
        await menu.showModal(new ModalBuilder().setCustomId("why").setTitle("Why?").addFields({ customId: "text", label: "Why" }));
        expect(sent()[0]).toMatchObject({ action: "show_modal", data: { customId: "why", fields: [{ customId: "text" }] } });
        const form = createInteraction(client, payload({ type: "modal", modal: { customId: "why", fields: { text: "Because" } } }));
        expect(form.isModal("why") && [form.getField("text"), form.getField("other"), form.message]).toEqual(["Because", "", null]);
    });

    it("rejects when BloumeChat refuses, and stays unanswered", async () => {
        const { client } = setup({ error: "Unknown or expired interaction" });
        const i = createInteraction(client, payload({ command: { publicId: "c", name: "help", options: [] } }));
        await expect(i.reply("Hi")).rejects.toBeInstanceOf(BloumeChatGatewayError);
        expect(i.answered).toBe(false);
        await expect(i.reply({ files: ["a.png"], ephemeral: true })).rejects.toThrow(/ephemeral/);
    });

    it("sends the files of an answer", async () => {
        const { client, sent } = setup();
        const i = createInteraction(client, payload({ command: { publicId: "c", name: "help", options: [] } }));
        await i.reply({ files: ["a.png"] });
        expect(sent()[0].data).toEqual({ fileUrl: "https://cdn.test/a.png" });
    });

    it("builders do not share their lists", () => {
        const menu = new SelectMenuBuilder().setCustomId("m").addOptions({ label: "A", value: "a" });
        const before = menu.toJSON();
        menu.addOptions({ label: "B", value: "b" }).setRange(0, 2);
        expect(before.options).toHaveLength(1);
        expect(menu.toJSON()).toMatchObject({ minValues: 0, maxValues: 2 });
    });
});
