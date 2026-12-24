import type { Page } from "playwright-core";
import { check } from "./page.ts";
export async function timelineAndMotion(page: Page) {
  if (await page.isHidden("#notes")) await page.click("#notes-toggle");
  const first = page.locator("#conversation article").first();
  const rail = () =>
    first.evaluate((el) => getComputedStyle(el, "::before").content);
  check((await rail()) === "none", "List should be the default");
  await page.click("#more");
  if (await page.isHidden("#log-style"))
    await page.click("#appearance summary");
  await page.selectOption("#log-style", "timeline");
  check((await rail()) !== "none", "Timeline missing");
  await page.reload();
  await page.waitForSelector("#node-e1");
  check(
    (await page.inputValue("#log-style")) === "timeline",
    "Remember log style",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.click("#example [data-layout=Constellation]");

  await page.waitForSelector(".map:not([data-moving])");
  const start = (await page.locator("#node-e1").boundingBox())!;
  const x = start.x + start.width / 2,
    y = start.y + start.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 70, y + 42);
  await page.mouse.up();
  const settled = await page
    .locator(".map")
    .evaluate((m) => m.hasAttribute("data-moving"));
  await page.waitForSelector(".map:not([data-moving])");
  await page.locator("#node-e1").press("Enter");
  const frames = await page.evaluate(async () => {
    document.getElementById("branches-toggle")!.click();
    const point = document.getElementById("node-e2")!;
    const frames = [];
    do {
      const style = getComputedStyle(point);
      frames.push([
        point.offsetLeft,
        point.offsetTop,
        new DOMMatrix(style.transform).a,
      ]);
      await new Promise(requestAnimationFrame);
    } while (point.closest(".map")!.hasAttribute("data-moving"));
    frames.push([point.offsetLeft, point.offsetTop, 1]);
    return frames;
  });
  check(settled, "Constellation snapped after release");
  check(
    frames.some(([, , scale]) => scale > 1) &&
      frames.every(
        ([x, y]) => x === frames.at(-1)![0] && y === frames.at(-1)![1],
      ),
    "New node should pop in place",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForSelector(".map:not([data-moving])");
  check(
    await page.evaluate(
      () =>
        document.querySelector(".zoom-tools")!.getBoundingClientRect().bottom <=
        document.querySelector("#minimap")!.getBoundingClientRect().top,
    ),
    "Zoom controls overlap the mobile minimap",
  );
  const usable = await page.evaluate(async () => {
    const claim = document.querySelector("#case-title")!;
    claim.textContent = claim.textContent.repeat(80);
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    return (
      !claim.closest(".graph-controls") &&
      document.querySelector(".map")!.clientHeight > 0
    );
  });
  check(usable, "Long claim collapsed the mobile constellation");
  await page.setViewportSize({ width: 1440, height: 900 });
}
