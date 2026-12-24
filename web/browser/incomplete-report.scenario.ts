import type { Page } from "playwright-core";
import { casePath, ids, incomplete, setup, submit } from "./fixture.ts";

export default async function (page: Page) {
  const { check, data, finish } = await setup(page);
  incomplete(data);
  await submit(page);
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith(casePath) &&
        response.request().method() === "GET" &&
        response.ok(),
    ),
    page.reload(),
  ]);
  await page.locator(`#node-${ids.claim}`).waitFor();
  if (await page.isHidden("#notes")) await page.click("#notes-toggle");
  check(
    await page.isVisible(
      `[data-event="${ids.explanation}"] .citation[data-node="${ids.passage}"]`,
    ),
    "Missing citation on saved answer",
  );
  check(
    await page.isHidden(`[data-event="${ids.explanation}"] .read-more`),
    "Short cited answer must fit",
  );
  const progress = page.locator(`#conversation [data-event="${ids.progress}"]`);
  check(
    (await progress.locator("p.excerpt").innerText()) ===
      "Checking the date of the departure." &&
      !(await progress.innerText()).includes("Investigator"),
    "Show the update once without the generic actor title",
  );
  const update = progress.locator("p.excerpt");
  check(
    await update.evaluate((el) => getComputedStyle(el).fontWeight === "400"),
    "Updates use regular weight",
  );
  const search = page.getByRole("searchbox");
  await search.fill("date of the departure");
  const hit = page.locator(`.case-row [data-node="${ids.progress}"]`);
  check(
    !(await hit.innerText()).includes("Investigator"),
    "Unexpected actor title in update results",
  );
  await hit.click();
  check(
    (await progress.isVisible()) &&
      (await page.isHidden("#detail")) &&
      (await page.isHidden("#node-" + ids.progress)),
    "Return to the update in the log",
  );
  const size = () => update.evaluate((el) => getComputedStyle(el).fontSize);
  await page.mouse.move(0, 0);
  const normalSize = await size();
  await update.hover();
  check((await size()) === normalSize, "Hover resized the update");
  check(
    (await page.isVisible("#run")) &&
      (await page.innerText("#status")).includes("Incomplete"),
    "Missing resume or incomplete status",
  );
  check(
    !(await page
      .locator(
        `#node-${ids.r1}, #node-${ids.r2}, [data-event="${ids.r1}"]:visible`,
      )
      .count()),
    "Rejections leaked into map or log",
  );
  await page
    .locator("#conversation summary", { hasText: "View errors" })
    .click();
  check(
    (await page.isVisible(`[data-event="${ids.r1}"]`)) &&
      (await page.innerText(`[data-event="${ids.r2}"]`)).includes(
        `${ids.source} (source)`,
      ),
    "Missing rejected actions",
  );
  await page.click("#conversation .report-link.primary");
  check(
    (await page.innerText("#report")).includes("Incomplete investigation"),
    "Missing incomplete heading",
  );
  check(
    (await page.innerText("#report")).includes(
      "The earlier assessment needs review.",
    ),
    "Missing outdated assessment explanation",
  );
  check(
    (await page.isVisible("#copy-report svg")) &&
      (await page.innerText("#report-classification")) === "Unclassified",
    "Missing copy icon or report classification",
  );
  const answer = page.locator("#report .report-body").first();
  check(
    (await answer.locator(`button[data-node="${ids.source}"]`).count()) === 1 &&
      (await answer.innerText()).includes("[e999]"),
    "Missing inline reference",
  );
  const matches = answer.locator(`button[data-node="${ids.publisher}"]`);
  check(
    (await matches.count()) === 2 &&
      (await matches.last().getAttribute("aria-label"))!.endsWith("Airport"),
    "Ambiguous or repeated publisher match",
  );
  await matches.last().click();
  check(
    await page.evaluate(
      () => document.activeElement!.textContent === "Airport",
    ),
    "Wrong publisher",
  );
  await page.click("#dismiss");
  check(await page.isVisible("#report[open]"), "Citation closed report");
  await matches.first().click();
  check(
    await page.evaluate(
      () => document.activeElement!.textContent === "Schedule",
    ),
    "Focused a snippet instead of the result",
  );
  check(
    await page.isVisible(
      '#inspector a[href="https://skywire.example/schedule"]',
    ),
    "Search match did not open",
  );
  return finish();
}
