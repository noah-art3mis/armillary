import assert from "node:assert/strict";
import { createServer, type ViteDevServer } from "vite";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "playwright-core";
import { playwright } from "../web/browser/run.ts";
import { shareLink } from "../replay/share.ts";
import { loadArchive } from "../replay/archive.ts";

const edits: Record<string, string> = {
  "/ui/Header.svelte": "<header",
  "/web/CaseStatus.svelte": 'id="case-status"',
  "/web/Live.svelte": 'id="workbench"',
  "/web/Knowledge.svelte": 'id="knowledge-view"',
  "/web/Settings.svelte": 'id="settings"',
  "/web/Library.svelte": 'id="saved"',
  "/web/Home.svelte": 'id="home"',
  "/web/StarTargets.svelte": 'id="star-targets"',
  "/ui/GraphWorkspace.svelte": 'id="example"',
  "/ui/Report.svelte": 'id="report"',
  "/ui/GraphCard.svelte": "data-kind={item.kind}",
  "/ui/Methodology.svelte": 'id="methodology"',
  "/prototype/MethodOutline.svelte": "value={id}",
};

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
          for (const path of changed)
            if (id.endsWith(path))
              return code.replace(edits[path], '$& data-edited="yes"');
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
    async function reload(path: string) {
      const client = server.environments.client;
      const mod = await client.moduleGraph.getModuleByUrl(path);
      assert.ok(mod);
      edit(path);
      await client.reloadModule(mod);
    }
    if (mode === "live") {
      for (const path of ["/ui/Header.svelte", "/web/CaseStatus.svelte"]) {
        await reload(path);
        if (path.includes("Header"))
          await check(async (page) => {
            await page.locator("header[data-edited]").waitFor();
          });
        else
          await check(async (page) => {
            await page
              .locator("#case-status[data-edited]")
              .waitFor({ state: "attached" });
          });
        await check(async (page) => {
          if ((await page.locator("#status").count()) !== 1)
            throw Error("Verdict was duplicated");
          await page.locator("#spent").focus();
          if (!(await page.locator("#cost-details:popover-open").count()))
            throw Error("Cost breakdown lost after replacement");
          await page.keyboard.press("Escape");
          await page.locator("#spent").blur();
        });
      }
    }
    for (const name of ["GraphWorkspace", "GraphCard", "Report"]) {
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
      await reload("/ui/" + name + ".svelte");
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
    if (mode === "live") {
      await check(async (page) => {
        await page.click("#view-knowledge");
        await page.locator("#knowledge-view[open]").waitFor();
        await page.fill("#browse-query", "NB24");
        await page.click("#browse-tabs [data-category=Subjects]");
        await page
          .locator("#projection")
          .getByText("Cargo flight NB24", { exact: true })
          .first()
          .waitFor();
      });
      await reload("/web/Knowledge.svelte");
      await check(async (page) => {
        const dialog = page.locator("#knowledge-view[data-edited]");
        await dialog.waitFor({ state: "attached" });
        if (
          !(await dialog.isVisible()) ||
          (await page.inputValue("#browse-query")) !== "NB24" ||
          !(await dialog
            .locator("[data-category=Subjects][aria-pressed=true]")
            .count()) ||
          !(await dialog
            .locator("#projection")
            .getByText("Cargo flight NB24", { exact: true })
            .first()
            .isVisible())
        )
          throw Error(
            "Browse lost its open dialog, search, category or result on replacement",
          );
        await page.click("#close-knowledge");
        await page
          .locator("#workbench > #citation-preview")
          .waitFor({ state: "attached" });
        await page.locator("#node-claim").hover();
        await page.locator("#citation-preview:popover-open").waitFor();
        await page.mouse.move(0, 0);
      });
    }
    await check(async (page) => {
      if (await page.locator("#knowledge-view[open]").count())
        await page.keyboard.press("Escape");
      await page.click("#more");
      await page.click(".method-link");
      await page
        .locator("#method-outline")
        .getByText("Keeping facts in context", { exact: true })
        .click();
      await page
        .locator("#methodology .point[data-kind=Idea]")
        .first()
        .press("Enter");
      await page.locator("#methodology #detail").waitFor();
    });
    await reload("/ui/Methodology.svelte");
    await check(async (page) => {
      await page.locator("#methodology[data-edited]").waitFor();
      if (
        !(await page.locator("#methodology .point").count()) ||
        !(await page.locator("#method-outline button").count())
      )
        throw Error("Methodology lost the graph or outline on edit");
    });
    await reload("/prototype/MethodOutline.svelte");
    await check(async (page) => {
      const outline = page.locator("#method-outline");
      await outline.locator("button[data-edited]").first().waitFor();
      if (
        (await outline.locator("[aria-current=true]").innerText()) !==
          "Keeping facts in context" ||
        !(await page.locator("#methodology #detail").isVisible())
      )
        throw Error("Methodology lost its topic or selection");
      await page.click("#methodology #dismiss");
      await outline.getByText("All topics", { exact: true }).click();
      await page
        .locator("#methodology .point[data-kind=Dataset]")
        .first()
        .waitFor();
      await page.click("#methodology > a");
      await page.locator("#example .point").first().waitFor();
      if (
        !(await page.evaluate(
          () => document.documentElement.dataset.initialRoute === location.href,
        ))
      )
        throw Error("Page reloaded");
    });
    if (mode === "live") {
      await check(async (page) => {
        await page.evaluate(() => (location.hash = "#start"));
        await page.locator("canvas.sky").waitFor();
        await page.fill("#claim", "A fictional claim");
        await page.locator("#files").setInputFiles({
          name: "note.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("fictional"),
        });
        await page.locator("#uploads button").waitFor();
      });
      await reload("/web/Home.svelte");
      await check(async (page) => {
        await page.locator("#home[data-edited]").waitFor();
        if (!(await page.locator("#uploads").innerText()).includes("note.txt"))
          throw Error("Home lost the draft attachment");
        await page.waitForFunction(() => {
          const canvas =
            document.querySelector<HTMLCanvasElement>("canvas.sky")!;
          return (
            canvas.width === Math.floor(canvas.clientWidth * devicePixelRatio)
          );
        });
      });
      await reload("/web/StarTargets.svelte");
      await check(async (page) => {
        await page.locator("#star-targets[data-edited]").waitFor();
        await page.waitForFunction(
          () =>
            !!document.querySelector<HTMLButtonElement>("#star-targets button")
              ?.style.transform,
        );
      });
      const checkHomeDialogs = async (page: Page) => {
        await page.click("#home-library");
        await page.locator("#saved[open] #cases a").first().waitFor();
        await page.click("#close-saved");
        await page.click("#funding-button");
        await page.locator("#settings[open] #settings-title").waitFor();
        await page.click("#key-privacy");
        await page.click("#close-privacy");
        await page.click("#provider");
        await page.click("#models[open] .close");
        await page.click("#close-settings");
      };
      await reload("/web/Live.svelte");
      await check(async (page) => {
        await page.locator("#workbench[data-edited]").waitFor();
        if (
          (await page.inputValue("#claim")) !== "A fictional claim" ||
          !(await page.locator("#uploads").innerText()).includes("note.txt")
        )
          throw Error("Live lost the draft or attachment");
        await page.locator("#uploads button").click();
        if (await page.locator("#uploads button").count())
          throw Error("Cannot remove preserved attachment");
      });
      await check(checkHomeDialogs);
      await reload("/web/Settings.svelte");
      await reload("/web/Library.svelte");
      await check(async (page) => {
        await page
          .locator("#settings[data-edited]")
          .waitFor({ state: "attached" });
        await page
          .locator("#saved[data-edited]")
          .waitFor({ state: "attached" });
      });
      await check(checkHomeDialogs);
    }
    console.log(mode + " hot updates passed");
  } finally {
    await cli("close").finally(() => rm(dir, { recursive: true, force: true }));
  }
}
