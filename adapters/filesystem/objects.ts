import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
export function localObjects(dir: string) {
  const folder = join(dir, "objects");
  return {
    async put(key: string, bytes: Buffer) {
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
    get: (key: string) => readFile(join(folder, key)),
  };
}
