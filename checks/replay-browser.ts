import type { Page } from "playwright-core";

export default async (page: Page) => {
  const at = "2026-12-19T02:00:00.000Z";
  const failed = {
    format: "armillary",
    version: 1,
    plan: {
      submittedText: "Airport closed. Flights cancelled.",
      model: "fixture",
      strategy: "primary-first",
      evidence: "live-web",
    },
    events: [
      { type: "claim", at, text: "Airport closed" },
      { type: "start", at },
      { type: "failed", at },
    ],
    graph: {
      nodes: [{ id: "claim", type: "claim", text: "Airport closed" }],
      edges: [],
    },
    metrics: { status: "failed", toolCalls: 0 },
    report: null,
  };
  await page.evaluate((data) => {
    const control = document.querySelector<HTMLInputElement>("#archive-file")!;
    const transfer = new DataTransfer();
    transfer.items.add(new File([JSON.stringify(data)], "test.json"));
    control.files = transfer.files;
    control.dispatchEvent(new Event("change"));
  }, failed);
  await page.locator(".point").first().waitFor();
  const status = await page.locator(".case [role=status]").textContent();
  if (status !== "Investigation failed")
    throw Error(status ?? "Missing investigation status");
  if (!(await page.locator("#share").count()))
    throw Error("missing share button");
  await page.click("#share");
  await page.locator("#sharing[open]").waitFor();
  const code = await page.locator("#share-value").inputValue();
  const url = page.url();
  await page.goto(url.split("#")[0]);
  await page.click("#paste-code");
  await page.fill("#import-code", "bad");
  await page.click("#read-code");
  await page.locator("#import-error:not(:empty)").waitFor();
  await page.fill("#import-code", code);
  await page.click("#read-code");
  await page.locator("#node-claim").waitFor();
  if ((await page.locator(".case [role=status]").textContent()) !== status)
    throw Error("import changed replay");
  await page.locator("#node-claim").click();
  if (
    (await page.locator("#inspector blockquote").first().textContent()) !==
      "Airport closed" ||
    !(await page.locator("#inspector").textContent())!.includes(
      "Flights cancelled.",
    )
  )
    throw Error("Claim must be distinct from the complete submission");
  await page.click("#more");
  await page.click(".method-link");
  await page.locator("#methodology").waitFor();
  if (!(await page.isVisible("#node-method-11")))
    throw Error("Missing replay methodology");
  await page.click("#node-method-11");
  await page.click("#connections");
  await page.click("#close-relations");
  await page.click("#methodology > a");
  await page.locator("#node-claim").waitFor();
  if (!(await page.isVisible("#inspector blockquote")))
    throw Error("Lost replay pin");
  await page.locator("#dismiss").click();
  if (!(await page.locator("#reset").count())) throw Error("missing reset");
  await page.click("#more");
  await page.click("#reset");
  await page.locator("#start:not([hidden])").waitFor();
  if (await page.locator(".point").count())
    throw Error("reset left graph state");

  await page
    .locator("#archive-file")
    .setInputFiles("checks/fixtures/completed-replay.json");
  await page.click("#open-report");
  const summary = (await page.locator("#report-summary").textContent())!;
  if (!summary.includes("Refuted") || !summary.includes("Origin unresolved"))
    throw Error("Lost verdict or unresolved origin");
  await page.click('#verification [data-node="fact-0"]');
  await page.locator("#report[open] #detail:popover-open").waitFor();
  if (
    !(await page.locator("#inspector").textContent())!.includes(
      "Flights continued",
    )
  )
    throw Error("Missing finding in the report drawer");
  await page.click('#inspector [data-node="citation-0-0"]');
  const href = await page.locator("#inspector a").getAttribute("href");
  if (href !== "https://example.org/log#page=3:~:text=Airport%20open")
    throw Error("Lost saved page or quotation anchor");
  return "passed";
};
