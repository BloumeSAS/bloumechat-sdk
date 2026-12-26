import { afterEach, describe, expect, it, vi } from "vitest";
import { BloumeChat } from "../bloumechat";
import { BloumeChatGatewayError } from "../errors";
import { GatewayManager } from "../gateway/GatewayManager";
import { EmbedBuilder } from "../structures/EmbedBuilder";
import { Message } from "../structures/Message";

type Reply = (payload: any, ack: (result: object) => void) => void;

function connect(reply: Reply) {
    const client = new BloumeChat();
    const handlers = new Map<string, (data: any) => void>();
    const emit = vi.fn((_event: string, payload: any, ack: (result: object) => void) => reply(payload, ack));
    const socket = { on: (event: string, handler: (data: any) => void) => handlers.set(event, handler), emit };
    (client as any).socket = socket;
    (client as any)._token = "BC.token";
    new GatewayManager(client).attach(socket as any);
    return { client, emit, receive: (event: string, data: any) => handlers.get(event)?.(data) };
}

const incoming = (extra: object = {}) => ({
    publicId: "msg_1",
    channelPublicId: "chan_1",
    content: "hi",
    createdAt: new Date().toISOString(),
    author: { publicId: "user_1", name: "Alice", tag: "0001" },
    ...extra,
});

afterEach(() => vi.unstubAllGlobals());

describe("sendMessage", () => {
    it("rejects at once with the reason when the message is refused", async () => {
        const { client } = connect((_payload, ack) => ack({ error: "chat.errors.forbidden", code: "PERMISSION_DENIED" }));
        const error = await client.sendMessage("chan_1", "hi").catch(e => e);
        expect(error).toBeInstanceOf(BloumeChatGatewayError);
        expect(error.code).toBe("chat.errors.forbidden");
        expect(client.listenerCount("message")).toBe(0);
    });

    it("resolves to the published message, whichever of the two answers comes first", async () => {
        for (const isAckFirst of [true, false]) {
            const link: { receive?: (event: string, data: any) => void } = {};
            const { client, receive } = connect((payload, ack) => {
                const publish = () => link.receive?.("message:new", incoming({ nonce: payload.nonce, content: "published" }));
                if (isAckFirst) ack({ publicId: "msg_1" });
                publish();
                if (!isAckFirst) ack({ publicId: "msg_1" });
            });
            link.receive = receive;
            expect((await client.sendMessage("chan_1", "hi")).content).toBe("published");
        }
    });

    it("still resolves when only the acknowledgement arrives", async () => {
        const { client } = connect((_payload, ack) => ack({ publicId: "msg_7" }));
        const message = await client.sendMessage("chan_1", "hi");
        expect([message.id, message.content]).toEqual(["msg_7", "hi"]);
    });

    it("uploads the files with the token of the bot, and fills in the poll", async () => {
        const fetch = vi.fn(async () => new Response(JSON.stringify({ fileUrl: "https://cdn.test/a.txt" })));
        vi.stubGlobal("fetch", fetch);
        const { client, emit } = connect((_payload, ack) => ack({ publicId: "msg_1" }));
        await client.sendMessage("chan_1", {
            files: [{ name: "a.txt", data: Buffer.from("abc") }],
            poll: { question: "Ok?", options: ["Yes", "No"] },
        });
        const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit & { headers: Record<string, string>; body: FormData }];
        expect([url, init.headers.Authorization]).toEqual(["https://api.bloumechat.com/api/upload", "Bearer BC.token"]);
        expect((init.body.get("file") as File).name).toBe("a.txt");
        expect(emit.mock.calls[0]?.[1]).toMatchObject({ fileUrl: "https://cdn.test/a.txt", poll: { hours: 24, allowMultiple: false } });
    });

    it("refuses an empty message without asking the server", async () => {
        const { client, emit } = connect(() => undefined);
        await expect(client.sendMessage("chan_1", {})).rejects.toThrow(/non-empty/);
        expect(emit).not.toHaveBeenCalled();
    });
});

describe("Message actions", () => {
    it("edit() only sends what changes and waits for the answer", async () => {
        const { client, emit } = connect((_payload, ack) => ack({ ok: true }));
        const message = new Message(client, incoming({ embeds: [{ title: "Kept" }] }));
        await message.edit("new");
        expect(emit).toHaveBeenCalledWith("message:edit", { messagePublicId: "msg_1", content: "new" }, expect.any(Function));
        expect(message.embeds).toEqual([{ title: "Kept" }]);
        await message.edit(new EmbedBuilder().setTitle("T"));
        expect([message.content, message.embeds]).toEqual(["new", [{ title: "T" }]]);
    });

    it("delete() and react() reject when they are refused", async () => {
        const { client } = connect((_payload, ack) => ack({ error: "You cannot delete this message" }));
        const message = new Message(client, incoming());
        await expect(message.delete()).rejects.toThrow(/cannot delete/);
        await expect(message.react("👍")).rejects.toBeInstanceOf(BloumeChatGatewayError);
    });
});

describe("events", () => {
    it("hands over the events that were ignored, and interactions", () => {
        const { client, receive } = connect(() => undefined);
        const seen: string[] = [];
        for (const name of ["messageBulkDelete", "pollUpdate", "voiceMoved", "emojiCreate", "guildRaidAlert", "interactionCreate"] as const)
            client.on(name, () => seen.push(name));
        for (const event of ["message:bulk_deleted", "poll:updated", "voice:moved", "server:emoji:created", "server:raid_alert"])
            receive(event, {});
        receive("interaction:create", {
            token: "t",
            type: "command",
            user: { publicId: "u" },
            command: { publicId: "c", name: "help", options: [] },
        });
        expect(seen).toEqual(["messageBulkDelete", "pollUpdate", "voiceMoved", "emojiCreate", "guildRaidAlert", "interactionCreate"]);
    });

    it("dmNew fires once per private conversation, never for a server", () => {
        const { client, receive } = connect(() => undefined);
        const onDM = vi.fn();
        client.on("dmNew", onDM);
        receive("message:new", incoming({ serverPublicId: "server_1" }));
        receive("message:new", incoming());
        receive("message:new", incoming({ publicId: "msg_2" }));
        expect(onDM).toHaveBeenCalledTimes(1);
        expect(onDM.mock.calls[0]?.[0]).toMatchObject({ publicId: "chan_1", recipient: { name: "Alice" } });
    });
});
