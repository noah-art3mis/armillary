import assert from "node:assert/strict";
import { createServer, type ViteDevServer } from "vite";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "playwright-core";
import { playwright } from "../web/browser/run.ts";
import { shareLink } from "../replay/share.ts";
import { loadArchive } from "../replay/archive.ts";

for (const [mode, entry] of [
  ["replay", "replay"],
  ["live", "web"],
  ["development", "prototype"],
] as const) {
  const changed = new Set<string>();
  const server = await createServer({
    mode,
    configLoader: "native",
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0 },
    plugins: [
      {
        name: "test-component-edits",
        enforce: "pre",
        transform(code, id) {
          for (const name of changed)
            if (id.endsWith("/ui/" + name + ".svelte"))
              return code.replace(
                name === "GraphWorkspace"
                  ? 'id="example"'
                  : name === "Report"
                    ? 'id="report"'
                    : 'class="point"',
                '$& data-edited="yes"',
              );
        },
      },
    ],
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
    const route =
      mode === "live"
        ? origin + "/#case=" + (await airport(origin))
        : mode === "replay"
          ? await shareLink(
              loadArchive(
                JSON.parse(
                  await readFile(
                    "checks/fixtures/completed-replay.json",
                    "utf8",
                  ),
                ),
              ),
              origin + "/",
            )
          : origin + "/#springfield";
    await verifyUpdates(server, mode, route, (edit) => changed.add(edit));
  } finally {
    await server.close();
  }
}

async function airport(origin: string) {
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
    origin + "/api/cases/" + id + "/events" + (start ? "?start=" + start : ""),
  );
  assert.ok(stream.ok);
  await stream.text();
  const saved = await (await fetch(origin + "/api/cases/" + id)).json();
  assert.equal(saved.status, "done");
  return id;
}
async function verifyUpdates(
  server: ViteDevServer,
  mode: string,
  route: string,
  edit: (name: string) => void,
) {
  const dir = await mkdtemp(join(tmpdir(), "armillary-hmr-"));
  const cli = (...args: string[]) =>
    playwright("hmr-" + mode + "-" + process.pid, dir, ...args);
  const check = async (step: (page: Page) => Promise<void>) => {
    const result = await cli(
      "run-code",
      "async page=>{await (" + step.toString() + ")(page);return true}",
    );
    assert.ok(
      result.startsWith("### Result\ntrue"),
      mode + " " + result.split("### Ran")[0],
    );
  };
  try {
    await cli("open", route);
    await check(async (page) => {
      await page.locator("#example #node-main,#example #node-claim").waitFor();
      await page.evaluate(
        () => (document.documentElement.dataset.initialRoute = location.href),
      );
    });
    for (const name of ["GraphWorkspace", "GraphCard", "Report"]) {
      const client = server.environments.client;
      const mod = await client.moduleGraph.getModuleByUrl(
        "/ui/" + name + ".svelte",
      );
      assert.ok(mod);
      if (name === "Report" && mode !== "development")
        await check(async (page) => {
          await page.click("#open-report");
          const citation = page
            .locator("#report .citation,#report [data-node^=citation-]")
            .first();
          await citation.focus();
          await citation.press("Enter");
          await page.locator("#report #detail").waitFor();
        });
      edit(name);
      await client.reloadModule(mod);
      if (name === "GraphCard")
        await check(async (page) => {
          await page.locator("#example .point[data-edited]").first().waitFor();
        });
      if (name === "Report")
        await check(async (page) => {
          await page
            .locator("#report[data-edited]")
            .waitFor({ state: "attached" });
          if (
            !(await page.locator("#citation-preview").count()) ||
            !(await page.locator("#example #detail").count())
          )
            throw Error("Report replacement lost workbench elements");
          await page.click("#open-report");
          await page.locator("#report[open]").waitFor();
          await page.click("#dismiss-report");
        });
      await check(async (page) => {
        await page.locator("#example[data-edited]").waitFor();
        if (
          !(await page.evaluate(
            () =>
              document.documentElement.dataset.initialRoute === location.href,
          ))
        )
          throw Error("Page reloaded");
        const node = page.locator("#example #node-main,#example #node-claim");
        if (!(await node.isVisible())) throw Error("Graph disappeared");
        await node.press("Enter");
        await page.locator("#detail").waitFor();
        await page.click("#dismiss");
      });
    }
    await check(async (page) => {
      await page.locator("#example [data-layout=Constellation]").click();
      await page.locator("#example .map[data-view=Constellation]").waitFor();
    });
    if (mode === "live")
      await check(async (page) => {
        await page.click("#view-knowledge");
        await page.locator("#knowledge-view[open]").waitFor();
      });
    console.log(mode + " hot updates passed");
  } finally {
    await cli("close").finally(() => rm(dir, { recursive: true, force: true }));
  }
}
