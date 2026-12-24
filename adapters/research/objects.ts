import { PublicError } from "../../domain/rejection.ts";
import { digest } from "./documents.ts";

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
export function originals(objects: {
  put(key: string, bytes: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
}) {
  return {
    async save(bytes: Buffer, mime: string) {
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
    async original(key: string) {
      const match = /^([a-f0-9]{64})\.([a-z]+)$/u.exec(key);
      const mime = match && types.get(match[2]);
      if (!mime || typeof key !== "string") throw Error("Invalid object key");
      const bytes = await objects.get(key);
      if (digest(bytes) !== match[1])
        throw Error("Stored file differs from the original");
      return { bytes, mime };
    },
  };
}
