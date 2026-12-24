import type { Locator, Page } from "playwright-core";
import { ids, claim, setup, submit } from "./fixture.ts";

export default async function (page: Page) {
  const { check, finish } = await setup(page);
  await submit(page);
  if (!(await page.isVisible(`[data-event="${ids.report}"] .report-link`)))
    throw Error("Report link missing");
  const question = page.locator(`#conversation [data-event="${ids.cargo}"]`);
  check(
    !(await question.locator("summary").count()) &&
      (await question.locator("p.excerpt").isVisible()),
    "Expected compact question text",
  );
  const finding = page.locator(`#conversation [data-event="${ids.fact}"]`);
  check(
    await finding.evaluate((row) => {
      const title = row
        .querySelector(".excerpt-wrap > .chip")!
        .getBoundingClientRect();
      const chips = row.querySelector(":scope > span")!.getBoundingClientRect();
      return (
        chips.top >= title.bottom &&
        chips.bottom <=
          row.querySelector("p.excerpt")!.getBoundingClientRect().top
      );
    }),
    "Finding citations belong between the title and detail",
  );
  check(
    !(await page
      .locator(
        `#conversation [data-event="${ids.passage}"] > span .citation[data-node="${ids.source}"]`,
      )
      .count()),
    "Passage repeats its source",
  );
  const quote = page.locator(
    `#conversation [data-event="${ids.passage}"] blockquote`,
  );
  check(
    await quote.evaluate(
      (el) =>
        getComputedStyle(el).fontStyle === "italic" &&
        getComputedStyle(el).paddingInlineStart === "0px" &&
        el.textContent.startsWith("“"),
    ),
    "Passage needs an inline quotation",
  );
  check(
    (await page
      .locator(
        `#conversation [data-event="${ids.fact}"] p .citation[data-node="${ids.passage}"]`,
      )
      .count()) === 1,
    "Missing inline passage chip",
  );
  check(
    !(await page
      .locator(`#conversation [data-event="${ids.lookup}"] summary`)
      .count()),
    "Search details must use the text preview",
  );
  const checkPreview = async (item: Locator) => {
    const more = item.getByRole("button", { name: "Read more" });
    await more.waitFor();
    check(
      await item.evaluate((row) => {
        const link = row.querySelector(".read-more:not([hidden])")!,
          text = link.parentElement!.querySelector(".excerpt")!;
        const box = text.getBoundingClientRect(),
          rect = link.getBoundingClientRect();
        const line = parseFloat(getComputedStyle(text).lineHeight);
        return (
          Math.abs(box.height - 3 * line) < 1 &&
          Math.abs(rect.right - box.right) < 2 &&
          Math.abs(rect.bottom - box.bottom) < 2
        );
      }),
      "Read more belongs at the end of line three",
    );
    await more.click();
    await page.click("#more");
    await page.selectOption("#language", "en");
    if (!(await item.getByRole("button", { name: "Show less" }).isVisible()))
      throw Error("Redraw collapsed entry");
    await item.getByRole("button", { name: "Show less" }).click();
    await more.waitFor();
  };
  await checkPreview(page.locator(`#conversation [data-event="${ids.fact}"]`));
  await page.getByRole("tab", { name: "Nodes" }).click();
  await page.click('summary[data-kind="Finding"]');
  const findingRow = page.locator(`.case-row:has([data-node=${ids.fact}])`);
  check(
    await findingRow.evaluate((row) => {
      const heading = row.closest("details")!.querySelector("summary")!;
      return (
        heading.dataset.kind === "Finding" &&
        row.querySelector("small")!.innerText === "#07 · Contradicts" &&
        [row, heading].every(
          (element) => getComputedStyle(element).borderBottomWidth === "0px",
        )
      );
    }),
    "Nodes should group findings without repeated types or rules",
  );
  await checkPreview(findingRow);
  await page.click('summary[data-kind="Leads"]');
  if (
    (await page.locator('summary[data-kind="Leads"] span').innerText()) !==
      "2" ||
    !(
      await page.innerText(`#notes .case-match[data-node=${ids.roster}]`)
    ).includes("pursued") ||
    (
      await page.innerText(`#notes .case-match[data-node=${ids.dispatch}]`)
    ).includes("pursued")
  )
    throw Error("Distinguish pursued and open leads");
  await page.getByRole("tab", { name: "Log" }).click();
  await page.hover("#spent");
  const costs = page.locator("#cost-details");
  check(
    (await costs.isVisible()) &&
      (await costs.innerText()).includes("$0.024") &&
      (await costs.innerText()).includes("$0.007") &&
      (await costs.innerText()).includes("Exa"),
    "Missing cost breakdown",
  );
  await page.mouse.move(0, 0);
  await page.click(`[data-event="${ids.report}"] .report-link`);
  const coverage = page.locator("#report .report-coverage");
  if (
    !(await coverage.isVisible()) ||
    (await coverage.locator("table").isVisible()) ||
    !(await page.locator("#report .report-coverage + .report-costs").count())
  )
    throw Error("Coverage should start collapsed directly above costs");
  await coverage.locator("summary").click();
  check(
    await coverage.locator("table").isVisible(),
    "Expand coverage independently",
  );
  const reportCosts = page.locator("#report .report-costs");
  if (
    !(await reportCosts.isVisible()) ||
    (await reportCosts.locator("table").first().isVisible())
  )
    throw Error("Model and costs should start collapsed");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await reportCosts.locator("summary").click();
  await page.waitForFunction(() => {
    const el = document.querySelector(
      ".report-costs table:last-child tr:last-child td",
    )!;
    const r = el.getBoundingClientRect();
    return (
      document
        .elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        ?.closest("td") === el
    );
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const breakdown = await reportCosts.innerText();
  for (const text of [
    "GPT-6 Luna",
    "openai/gpt-6-luna",
    "OpenRouter",
    "Exa",
    "500",
    "$1.00",
    "Model cost",
    "$0.024",
    "$0.007",
    "$0.031",
    "Reference rates per million tokens",
    "$0.10",
    "$0.01",
    "$0.50",
  ])
    if (!breakdown.includes(text))
      throw Error("Missing model or cost detail " + text);
  await reportCosts.locator("summary").click();
  check(
    (await page.innerText("#report-title")) === "Cargo flights continued" &&
      (await page.innerText("#report .report-summary q")) === claim &&
      (await page.isVisible(
        `#report .report-summary [data-node="${ids.report}"]`,
      )) &&
      (await page.innerText("#report-classification")) === "Refuted" &&
      !/classification: refuted|verdict: claim refuted/i.test(
        await page.innerText("#report"),
      ),
    "Show the claim and a linked explanation without repeated verdict labels",
  );
  check(
    (await page
      .locator("#report .report-coverage > table.coverage tbody:first-child tr")
      .evaluateAll((rows: HTMLTableRowElement[]) =>
        rows
          .map((row) =>
            [...row.cells].map((cell) => cell.textContent).join(" "),
          )
          .join(" · "),
      )) === "Searches 1 · Results 1 · Unique URLs 1 · Opened 0 of 1",
    "Missing search coverage",
  );
  check(
    (await page.locator(".evidence-source").count()) === 1 &&
      (await page.locator(".evidence-source").evaluate((group) => {
        const left = (selector: string) =>
          group.querySelector(selector)!.getBoundingClientRect().left;
        return (
          getComputedStyle(group).borderTopWidth === "0px" &&
          left("li") === left("strong") &&
          group.scrollWidth === group.clientWidth
        );
      })) &&
      (await page.locator(".evidence-source li").count()) === 2 &&
      (await page.locator(".evidence-source a").count()) === 0 &&
      (await page
        .locator(`.evidence-source .citation[data-node=${ids.source}]`)
        .count()) === 1,
    "Passages not grouped by source",
  );
  check(
    await page.isVisible(
      `.report-entry .report-body [data-node="${ids.passage}"]`,
    ),
    "Finding paragraph lacks its citation",
  );
  check(
    await page.isVisible(
      `[data-event="${ids.report}"][data-verdict="Refuted"]`,
    ),
    "Verdict missing from timeline",
  );
  check(
    (await page.locator("#report[open] ol li").count()) === 2 &&
      (await page.isVisible("#report strong")) &&
      !(await page.locator("#report img").count()),
    "Unsafe or missing list rendering",
  );
  await page.keyboard.press("Escape");
  await page.locator(`#node-${ids.report}`).press("Enter");
  check(
    (await page.locator("#inspector .report-body .citation").count()) === 2,
    "Missing grouped citations in verdict card",
  );
  check(
    (await page.innerText("#inspector")).match(/refuted/gi)?.length === 1,
    "Verdict card needs its own classification even without a stance",
  );
  check(
    (await page.isVisible("#inspector h5")) &&
      (await page.locator("#inspector ol li").count()) === 2 &&
      (await page.isVisible("#inspector ol strong")) &&
      !(await page.locator("#inspector img").count()),
    "Report cards must render safe Markdown even without actor metadata",
  );
  await page.click("#dismiss");
  return finish();
}
