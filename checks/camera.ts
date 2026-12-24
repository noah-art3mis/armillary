import type { Page } from "playwright-core";

export default async (page: Page) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    Object.defineProperty(window, "EventSource", {
      value: class {
        onmessage!: (event: { data: string }) => void;
        constructor() {
          window.send = (e) =>
            this.onmessage({
              data: JSON.stringify({ at: new Date().toISOString(), ...e }),
            });
        }
        close() {}
      },
      writable: true,
    });
  });
  await page.reload();
  await page.evaluate(() => {
    const q = (s: string) => document.querySelector<HTMLElement>(s)!;
    window.send({ type: "claim", text: "Long investigation" });
    window.send({ type: "start" });
    window.send({
      type: "skill",
      decision: "open",
      event: "submitted",
      thread: "one",
      reason: "Check",
      trigger: "claim",
      previous: null,
    });
    for (let i = 0; i < 15; i++)
      window.send({ type: "web", text: "Search " + i, search: true });
    const card = q("#node-web-14"),
      box = card.getBoundingClientRect(),
      map = q(".map").getBoundingClientRect();
    if (
      box.width < card.offsetWidth - 1 ||
      box.top < map.top ||
      box.bottom > map.bottom
    )
      throw Error("newest card unreadable");
    q("#zoom-out").click();
    const before = card.getBoundingClientRect();
    window.send({ type: "web", text: "Another search", search: true });
    const after = q("#node-web-14").getBoundingClientRect();
    if (
      Math.abs(before.width - after.width) > 1 ||
      Math.abs(before.top - after.top) > 1
    )
      throw Error("manual zoom lost");
  });
  const target = page.locator("#node-web-14");
  await target.dblclick();
  const centered = () =>
    target.evaluate((el: HTMLElement) => {
      const a = el.getBoundingClientRect(),
        b = el.closest(".map")!.getBoundingClientRect();
      return (
        a.width >= el.offsetWidth &&
        Math.abs(a.left + a.width / 2 - b.left - b.width / 2) < 2 &&
        Math.abs(a.top + a.height / 2 - b.top - b.height / 2) < 2
      );
    });
  if (!(await centered())) throw Error("double-click should focus");
  await page.locator("#center-map").click();
  await target.focus();
  await page.keyboard.press("f");
  if (!(await centered())) throw Error("keyboard focus");
  return "passed";
};
