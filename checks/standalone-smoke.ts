import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { preview } from "vite";
import { browserSession } from "./browser-session.ts";

const server = await preview({
  configFile: false,
  preview: { host: "127.0.0.1", port: 0 },
});
try {
  const url = server.resolvedUrls?.local[0];
  if (!url) throw Error("Missing Vite preview URL");
  const dir = await mkdtemp(join(tmpdir(), "armillary-standalone-"));
  try {
    const archive = "checks/fixtures/completed-replay.json";
    await mkdir(join(dir, "checks/fixtures"), { recursive: true });
    await copyFile(archive, join(dir, archive));
    for (const [name, path, expected] of [
      ["browser", "", "Browser checks passed"],
      ["replay-browser", "replay.html"],
      ["navigation", "#springfield"],
      ["graph-drag", "#springfield", "drag passed"],
    ] as const) {
      await browserSession(
        dir,
        url + path,
        name,
        "checks/" + name + ".ts",
        expected,
      );
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
} finally {
  await server.close();
}
