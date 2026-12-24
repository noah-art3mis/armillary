import type { Page } from "playwright-core";
import { check } from "./page.ts";
export async function caseNavigation(page: Page) {
  await page.addInitScript(() => {
    window.addEventListener("error", (event) => {
      if (event.message.includes("ResizeObserver loop"))
        document.documentElement.dataset.resizeError = event.message;
    });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.reload();
  await page.locator("#node-claim").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  check(
    !(await page.locator("html").getAttribute("data-resize-error")),
    "Airport startup triggered a ResizeObserver loop",
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.locator("#node-claim").waitFor();
  check(
    (await page.locator("#example .graph-controls [data-layout]").count()) ===
      2,
    "Missing layout pair",
  );
  check(
    (await page.innerText("#status")).includes("Refuted"),
    "Completed case must show its verdict",
  );
  check(
    await page.evaluate(() => {
      const map = document.querySelector(".map");
      return (
        document.elementFromPoint(
          document.querySelector("#status")!.getBoundingClientRect().right + 10,
          document
            .querySelector("#example .graph-controls")!
            .getBoundingClientRect().bottom - 15,
        ) === map
      );
    }),
    "Graph should be interactive beside the toolbar",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const steady = await page.evaluate(() => {
    const n = document.querySelector("#node-e1")!;
    const w = n.getBoundingClientRect().width;
    document
      .querySelector<HTMLButtonElement>("#example [data-layout=Constellation]")!
      .click();
    return Math.round(n.getBoundingClientRect().width) === Math.round(w);
  });
  check(steady, "Node width jumps on first frame");
  await page.waitForSelector("#example .map:not([data-moving])");
  await page.click("#open-evidence");
  const branches = page.locator("#branches-toggle");
  check(
    (await branches.isVisible()) && (await branches.isDisabled()),
    "Keep branches visible and disabled in Evidence",
  );
  check(
    await page.locator("#example .edge[data-leaving]").count(),
    "Edges vanished before their nodes moved",
  );
  await page.waitForSelector("#example .map:not([data-moving])");
  check(
    !(await page.locator("#example .edge[data-leaving]").count()),
    "Old edges remain after motion",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.click("#open-investigation");
  check(await branches.isEnabled(), "Restore branch controls in Investigation");
  await page.click("#example [data-layout=Pyramid]");
  const sheet = page.locator("#notes");
  check(
    (await sheet.getByRole("tab").allTextContents()).join("|") ===
      "Log|Nodes" && !(await page.locator("#nodes-toggle").count()),
    "Expected a single Nodes tab in place of the drawer and type tabs",
  );
  const nodesTab = sheet.getByRole("tab", { name: "Nodes" });
  await nodesTab.click();
  const sources = sheet
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: "Source" }) });
  const source = sources.locator(".case-match").first();
  check(
    !(await sheet.locator(".case-results details[open]").count()),
    "Nodes should start with all groups collapsed",
  );
  await sources.locator("summary").click();
  check(await source.isVisible(), "Missing source card");
  await sources.locator("summary").click();
  check(await source.isHidden(), "Sources did not collapse");
  const search = sheet.getByRole("searchbox");
  await search.fill("nb24");
  check(
    (await source.isVisible()) &&
      (await sheet.locator(".case-match").count()) === 4,
    "Search should find the finding, assertion, source and observation",
  );
  await search.press("Enter");
  await search.press("Escape");
  check(
    (await sheet.isHidden()) && (await page.isVisible("#detail-title")),
    "Escape in search should close only the sheet",
  );
  await page.click("#notes-toggle");
  check(
    (await page.innerText("#inspector")).includes("NB24"),
    "Source search lost the matching card",
  );
  await sheet.getByRole("tab", { name: "Log" }).click();
  check((await search.inputValue()) === "nb24", "Tab change lost the search");
  await search.fill("");
  await nodesTab.click();
  check(await source.isHidden(), "Search lost collapsed groups");
  await sources.locator("summary").click();
  await sheet.getByRole("tab", { name: "Log" }).click();
  await page.click("#dismiss");
  await page.click("#more");
  check(
    (await page.isVisible("#save")) && !(await page.isVisible("#download")),
    "Only case data should be visible before expanding Advanced",
  );
  for (const [button, filename] of [
    ["#save", "case.json"],
    ["#download", "graph.jsonld"],
  ]) {
    if (button === "#download") {
      await page.click("#more");
      await page.click("#advanced summary");
      check(
        (await page.innerText(button)) === "Export knowledge graph",
        "Missing knowledge graph label",
      );
    }
    const downloaded = page.waitForEvent("download");
    await page.click(button);
    check(
      (await downloaded).suggestedFilename() === filename,
      "Incorrect file for " + button,
    );
  }
}
