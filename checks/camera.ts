// Run against the local investigator app in a fresh browser.
import type { Page } from "playwright-core";
import type { InvestigationEvent } from "../domain/events.ts";
import { deliverSnapshot, installStream } from "../web/browser/page.ts";

export default async (page: Page) => {
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const at = "2026-05-12T12:00:00Z";
  const title = "Did North Bay Airport close?";
  const events: InvestigationEvent[] = [
    { id: "claim", type: "claim", title, at },
    {
      id: "e1",
      type: "question",
      title: "Which flights departed?",
      parent: "claim",
      at,
    },
  ];
  const state = {
    id: "cafe",
    title,
    provider: "openrouter",
    status: "running",
    cost: 0,
    modelCost: 0,
    tokens: 0,
    revision: 1,
    events,
  };
  function append(index: number) {
    events.push({
      id: "search-" + index,
      type: "search",
      parent: "e1",
      title: "Departure search " + index,
      query: "North Bay departures " + index,
      results: [],
      at,
    });
  }
  for (let i = 0; i < 15; i++) append(i);
  await page.addInitScript(installStream);
  await page.route("**/api/cases/*", (route) => route.fulfill({ json: state }));
  const origin = new URL(page.url()).origin;
  async function openCase() {
    await page.goto(origin + "/#case=" + state.id);
    await page.reload();
    if (state.status === "running")
      await page.waitForFunction(
        () => typeof window.stream?.onmessage === "function",
      );
    await page.click("#branches-toggle");
    await page.evaluate(() => document.fonts.ready);
  }
  await openCase();
  const target = page.locator("#node-search-14");
  await target.waitFor();
  const errors: string[] = [];
  const readable = await target.evaluate((card: HTMLElement) => {
    const box = card.getBoundingClientRect();
    const map = card.closest(".map")!.getBoundingClientRect();
    return (
      box.width >= card.offsetWidth - 1 &&
      box.top >= map.top &&
      box.bottom <= map.bottom
    );
  });
  if (!readable) errors.push("newest card unreadable");

  await page.click("#zoom-out");
  const before = await target.boundingBox();
  if (!before) throw Error("Missing search card before update");
  append(15);
  state.revision++;
  await page.evaluate(deliverSnapshot, state);
  await page.locator("#node-search-15").waitFor();
  const after = await target.boundingBox();
  if (!after) throw Error("Missing search card after update");
  if (
    Math.abs(before.width - after.width) > 1 ||
    Math.abs(before.y - after.y) > 1
  )
    errors.push("manual zoom lost");

  const centered = () =>
    target.evaluate((el: HTMLElement) => {
      const a = el.getBoundingClientRect();
      const b = el.closest(".map")!.getBoundingClientRect();
      return (
        a.width >= el.offsetWidth &&
        Math.abs(a.left + a.width / 2 - b.left - b.width / 2) < 2 &&
        Math.abs(a.top + a.height / 2 - b.top - b.height / 2) < 2
      );
    });
  await target.dblclick();
  if (!(await centered())) errors.push("double-click should focus");
  await page.click("#center-map");
  await target.focus();
  await page.keyboard.press("f");
  if (!(await centered())) errors.push("keyboard focus");
  state.id = "fade";
  state.status = "done";
  await openCase();
  const completeOverview = await target.evaluate(
    (card: HTMLElement) =>
      card.getBoundingClientRect().width < card.offsetWidth - 1,
  );
  if (!completeOverview)
    errors.push("completed case should fit the whole graph");

  state.id = "d00d";
  state.status = "running";
  events.push({
    id: "e100",
    type: "question",
    title: "When did the terminal reopen?",
    parent: "claim",
    at,
  });
  await openCase();
  const fitted = await page
    .locator("#node-e100")
    .evaluate(
      (card: HTMLElement) =>
        card.getBoundingClientRect().width < card.offsetWidth - 1,
    );
  if (!fitted) errors.push("multiple branches should stay fitted to the map");
  if (errors.length) throw Error(errors.join(", "));
  return "passed";
};
