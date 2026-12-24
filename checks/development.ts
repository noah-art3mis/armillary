import assert from "node:assert/strict";
import { createServer } from "vite";

for (const [mode, entry] of [
  ["replay", "replay"],
  ["live", "web"],
  ["development", "prototype"],
] as const) {
  const server = await createServer({
    mode,
    configLoader: "native",
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0 },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    await server.listen();
    const origin = server.resolvedUrls?.local[0]?.replace(/\/$/, "");
    assert.ok(origin);
    const page = await (await fetch(origin + "/?dev")).text();
    assert.ok(page.includes("/@vite/client"));
    assert.ok(
      page.includes("/" + entry + "/main.ts"),
      mode + " loaded the wrong entry",
    );
    assert.equal(page.includes("<body data-offline>"), mode === "replay");
    assert.ok(!page.includes("<!-- Methodology -->"));
    if (mode !== "live") continue;
    const config = await (await fetch(origin + "/api/config")).json();
    assert.deepEqual(config.localKeys, {
      openrouter: "missing",
      exa: "missing",
    });
    assert.deepEqual(config.cases, []);
    const submit = (site: string) =>
      fetch(origin + "/api/cases", {
        method: "POST",
        headers: { origin: site, "content-type": "application/json" },
        body: JSON.stringify({ provider: "airport" }),
      });
    assert.equal((await submit("https://other.invalid")).status, 403);
    const created = await submit(origin);
    assert.ok(created.ok, await created.clone().text());
    const { id, start } = await created.json();
    const stream = await fetch(
      origin +
        "/api/cases/" +
        id +
        "/events" +
        (start ? "?start=" + start : ""),
    );
    assert.ok(stream.ok);
    await stream.text();
    const saved = await (await fetch(origin + "/api/cases/" + id)).json();
    assert.equal(saved.status, "done");
  } finally {
    await server.close();
  }
}
