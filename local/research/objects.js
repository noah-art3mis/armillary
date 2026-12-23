import { PublicError } from "../../domain/rejection.js";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { digest } from "../../live/documents.js";

export function localObjects(dir) {
  const folder = join(dir, "objects");
  return {
    async put(key, bytes) {
      await mkdir(folder, { recursive: true, mode: 0o700 });
      const path = join(folder, randomUUID());
      try {
        await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
        await rename(path, join(folder, key));
      } catch (error) {
        await unlink(path).catch(() => {});
        throw error;
      }
    },
    get: (key) => readFile(join(folder, key)),
  };
}

const types = new Map([
  ["txt", "text/plain"],
  ["md", "text/markdown"],
  ["pdf", "application/pdf"],
  ["html", "text/html"],
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["gif", "image/gif"],
  ["webp", "image/webp"],
]);
export function originals(objects) {
  return {
    async save(bytes, mime) {
      const ext = [...types].find(([, value]) => value === mime)?.[0];
      if (!ext) throw new PublicError("Unsupported media type");
      const sha256 = digest(bytes);
      const key = sha256 + "." + ext;
      await objects.put(key, bytes);
      return {
        key,
        sha256,
        mime,
        byteLength: bytes.length,
        at: new Date().toISOString(),
      };
    },
    async original(key) {
      const match = /^([a-f0-9]{64})\.([a-z]+)$/u.exec(key);
      const mime = types.get(match?.[2]);
      if (!mime || typeof key !== "string") throw Error("Invalid object key");
      const bytes = await objects.get(key);
      if (digest(bytes) !== match[1])
        throw Error("Stored file differs from the original");
      return { bytes, mime };
    },
  };
}
