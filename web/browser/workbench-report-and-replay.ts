import type { Page } from "playwright-core";
import { check } from "./page.ts";
export async function reportAndReplay(page: Page) {
  const sheet = page.locator("#notes");
  await page.click("#open-report");
  const billing = page.locator("#report .report-costs");
  await billing.locator("summary").click();
  const total = billing.locator("td").last();
  await total.waitFor();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
  check(
    await total.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return (
        document
          .elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
          ?.closest("td") === el
      );
    }),
    "Expanding costs reveals the total above the report footer",
  );
  await billing.locator("summary").click();
  check(
    await page
      .locator(".journal-report section > h4")
      .first()
      .evaluate((section) => {
        const heading =
          section.nextElementSibling!.querySelector(":scope > h5");
        return (
          heading &&
          parseFloat(getComputedStyle(section).fontSize) >
            parseFloat(getComputedStyle(heading).fontSize)
        );
      }),
    "Report section and finding headings need distinct levels",
  );
  await page.click("#report .report-coverage summary");
  const heights = await page
    .locator("#report[open] .coverage")
    .first()
    .evaluate((table: HTMLTableElement) =>
      Array.from(table.rows, (r) => r.offsetHeight),
    );
  check(
    heights.length && heights.every((h) => h === heights[0]),
    "Short coverage groups stretched to fill the column",
  );
  await page.locator("#report[open] .chip").first().click();
  await page.locator("#detail-title").waitFor();
  await page.click("#dismiss");
  check(await page.isVisible("#report[open]"), "Report lost its place");
  await page.keyboard.press("Escape");
  check(
    (await page.isHidden("#report")) && (await sheet.isVisible()),
    "Escape in report should keep the sheet open",
  );
  await page.click("#more");
  await page.click("#replay");
  await page.locator("#node-claim").press("Enter");
  check(
    (await page.getAttribute("#play", "aria-label")) === "Play" &&
      (await page.isVisible("#detail-title")),
    "Replay did not pause for reading",
  );
  await page.click("#dismiss");
  await page.click("#play");
  await page.selectOption("#speed", "16");
  await page
    .waitForFunction(
      () =>
        Number(document.querySelector<HTMLInputElement>("#position")!.value) >
        0,
    )
    .catch(() => {
      throw Error("Replay never started");
    });
  await page.locator("#position").press("Home");
  await page.selectOption("#speed", "2");
  check(
    (await page.inputValue("#position")) === "0" &&
      (await page.getAttribute("#play", "aria-label")) === "Play",
    "Speed change resumed paused replay",
  );
  check(
    (await page.locator('#conversation [aria-current="step"]').count()) === 1,
    "Missing replay highlight",
  );
  check(
    !(await page.locator(".map [data-agent]").count()),
    "The user claim is not agent activity",
  );
  await page.locator("#position").press("ArrowRight");
  await page.locator("#node-claim").press("Enter");
  check(
    (await page.isVisible("#node-e1[data-agent]")) &&
      !(await page.locator("#node-claim[data-agent]").count()),
    "Selecting a card moved the agent away from its question",
  );
  await page.click("#dismiss");
  check(await page.isHidden("#compose"), "Replay must be read-only");
  await page.click("#end");
  check(await page.isVisible("#compose"), "End replay");
  check(
    !(await page.locator(".map [data-agent]").count()),
    "Agent still present after replay",
  );
  await page.locator("#node-claim").press("Enter");
  await page.click("#more");
  await page.click(".method-link");
  await page.locator("#methodology").waitFor();
  await page.click("#methodology .point[data-kind=Paper]");
  await page.click("#methodology > a");
  await page.locator("#node-claim").waitFor();
  check(
    (await page.isVisible("#detail")) &&
      (await page.isVisible("#node-claim[aria-pressed=true]")),
    "Lost investigation pin",
  );
  await page.click("#dismiss");
}
