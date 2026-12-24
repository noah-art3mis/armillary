import type { InvestigationEvent } from "../domain/events.ts";
import { deliverSnapshot, installStream } from "./browser/page.ts";
// Run against the local app in a disposable browser.
import type { Page } from "playwright-core";

export default async (page: Page) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const title = "Did North Bay Airport close on 12 May?";
  const at = "2026-05-12T12:00:00Z";
  const events: InvestigationEvent[] = [
    { id: "main", type: "claim", title, at },
  ];
  const data = {
    id: "north",
    title,
    provider: "openrouter",
    status: "running",
    revision: 1,
    events,
  };
  function append() {
    const id = data.events.length;
    data.events.push({
      id: "e" + id,
      type: "question",
      title: "Did flight NB" + id + " depart?",
      parent: "main",
      at,
    });
  }
  for (let i = 0; i < 20; i++) append();
  await page.addInitScript(installStream);
  await page.route("**/api/cases/*", (route) => route.fulfill({ json: data }));
  await page.goto(page.url().split("#")[0]);
  await page.reload();
  await page.waitForSelector("#home");
  const log = page.locator("#conversation");
  const latest = () =>
    log
      .getByText(data.events.at(-1)!.title)
      .first()
      .waitFor({ state: "attached" });
  async function openCase() {
    await page.evaluate((id) => (location.hash = "case=" + id), data.id);
    await latest();
    if (await page.isHidden("#notes")) await page.click("#notes-toggle");
    await page.evaluate(() => document.fonts.ready);
  }
  async function update() {
    append();
    data.revision++;
    await page.evaluate(deliverSnapshot, data);
    await latest();
  }
  async function checkLatest(label: string) {
    // The drawer's ResizeObserver restores the reading position after layout.
    await page
      .waitForFunction(() => {
        const el = document.querySelector("#conversation")!;
        const last = el.lastElementChild!.getBoundingClientRect();
        const panel = el.getBoundingClientRect();
        return (
          panel.height > 0 && last.top < panel.bottom && last.bottom > panel.top
        );
      })
      .catch((cause) => {
        throw Error("Latest log entry out of view " + label, { cause });
      });
  }
  await openCase();
  await checkLatest("on first open");
  const first = await log.locator("article").first().elementHandle();
  const costs = page.locator("#report-content .report-costs");
  await costs.evaluate((el) => el.setAttribute("open", ""));
  await update();
  if (
    !(await first.evaluate((el) => el.isConnected)) ||
    !(await costs.evaluate((el) => el.hasAttribute("open")))
  )
    throw Error("Streaming replaced the journal or closed report costs");
  await checkLatest("after a result");
  const offset = await log.evaluate((el) => {
    el.scrollTop = el.clientHeight;
    return el.scrollTop;
  });
  await update();
  if (!offset || (await log.evaluate((el) => el.scrollTop)) !== offset)
    throw Error("New result interrupted reading");
  await log.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await update();
  await checkLatest("after returning to the bottom");
  await page.getByRole("tab", { name: "Nodes" }).click();
  await update();
  await page.getByRole("tab", { name: "Log" }).click();
  await checkLatest("after an update on Nodes");
  await page.click("#notes-close");
  await update();
  await page.click("#notes-toggle");
  await checkLatest("after an update while hidden");
  await page.evaluate(() => new Promise(requestAnimationFrame));
  // A quick close and reopen can happen before the next resize notification.
  append();
  data.revision++;
  await page.evaluate(async (next) => {
    document.querySelector<HTMLButtonElement>("#notes-close")!.click();
    window.stream.onmessage({ data: JSON.stringify(next) });
    document.querySelector<HTMLButtonElement>("#notes-toggle")!.click();
    await Promise.resolve();
    const log = document.querySelector("#conversation")!;
    const last = log.lastElementChild!.getBoundingClientRect();
    if (last.top >= log.getBoundingClientRect().bottom)
      throw Error("A quick reopen hid the newest entry");
  }, data);
  await log.evaluate((el) => (el.scrollTop = 0));
  append();
  data.id = "south";
  data.status = "done";
  await openCase();
  await checkLatest("after switching cases");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.click("#more");
  await log.evaluate((el) => (el.scrollTop = el.clientHeight));
  await page.click("#replay");
  await page.locator("#position").press("End");
  await latest();
  await checkLatest("after replay");
  return "passed";
};
