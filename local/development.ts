import type { Plugin } from "vite";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal } from "./http.ts";

export function developmentApi(): Plugin {
  let dispose: (() => Promise<void>) | undefined;
  return {
    name: "armillary-live-api",
    apply: "serve",
    async configureServer(server) {
      const dir = await mkdtemp(join(tmpdir(), "armillary-vite-"));
      const remove = () => rm(dir, { recursive: true, force: true });
      const local = await openLocal({ dir, env: {} }).catch(async (error) => {
        await remove();
        throw error;
      });
      dispose = async () => {
        await local.close();
        await remove();
      };
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith("/api/")) return local.handle(req, res);
        next();
      });
    },
    async closeBundle() {
      const close = dispose;
      dispose = undefined;
      await close?.();
    },
  };
}
