import { readFile } from "fs/promises";
import { basename } from "path";
import { BloumeChatAPIError } from "../errors/BloumeChatAPIError";

/** Path of a file, or its content with a name. */
export type FileInput = string | { name: string; data: Uint8Array | Blob; type?: string };

const PATH = "/api/upload";
const TIMEOUT_MS = 120_000;

/** Sends a file to BloumeChat and resolves to its address. */
export async function uploadFile(origin: string, token: string, file: FileInput, serverId?: string | null): Promise<string> {
    const { name, data, type } = typeof file === "string" ? { name: basename(file), data: await readFile(file), type: undefined } : file;
    const form = new FormData();
    form.append("file", data instanceof Blob ? data : new Blob([new Uint8Array(data)], type ? { type } : {}), name);

    const query = serverId ? `?serverPublicId=${encodeURIComponent(serverId)}` : "";
    const res = await fetch(`${origin}${PATH}${query}`, {
        method: "POST",
        body: form,
        headers: { Authorization: `Bearer ${token}`, "User-Agent": "BloumeChat-SDK" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new BloumeChatAPIError(res.status, PATH, await res.text());
    return ((await res.json()) as { fileUrl: string }).fileUrl;
}
