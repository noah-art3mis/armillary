import { ids, claim, setup, submit } from "./fixture.js";

export default async function (page) {
  const { check, finish } = await setup(page);
  await submit(page);
  if (!(await page.isVisible(`[data-event="${ids.report}"] .report-link`)))
    throw Error("Report link missing");
  if (await page.isVisible(`[data-event="${ids.cargo}"] details p`))
    throw Error("Question details expanded");
  await page.getByRole("tab", { name: "Nodes" }).click();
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
    );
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
      .locator("#report .journal-report > table.coverage tbody:first-child tr")
      .evaluateAll((rows) =>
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
        const left = (selector) =>
          group.querySelector(selector).getBoundingClientRect().left;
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
