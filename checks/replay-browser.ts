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
  const viewer = page.url();
  await page.goto(new URL("/", viewer).href);
  await page.evaluate((data) => {
    const control = document.querySelector<HTMLInputElement>("#archive-file")!;
    const transfer = new DataTransfer();
    const file = new File([""], "delayed.json");
    file.text = () =>
      new Promise((resolve) =>
        window.addEventListener(
          "release-import",
          () => resolve(JSON.stringify(data)),
          { once: true },
        ),
      );
    transfer.items.add(file);
    control.files = transfer.files;
    control.dispatchEvent(new Event("change", { bubbles: true }));
  }, failed);
  await page.click("#show-example");
  await page.locator("#node-main").waitFor();
  await page.evaluate(() => window.dispatchEvent(new Event("release-import")));
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
  if (!(await page.isVisible("#node-main")))
    throw Error("A stale file upload replaced Springfield");
  await page.goto(viewer);
  await page.evaluate((data) => {
    const control = document.querySelector<HTMLInputElement>("#archive-file")!;
    const transfer = new DataTransfer();
    transfer.items.add(new File([JSON.stringify(data)], "test.json"));
    control.files = transfer.files;
    control.dispatchEvent(new Event("change", { bubbles: true }));
  }, failed);
  await page.locator(".point").first().waitFor();
  const status = await page.locator(".case [role=status]").textContent();
  if (status !== "Investigation failed")
    throw Error(status ?? "Missing investigation status");
  const claimSummary = page.locator("#node-claim .summary");
  const lines = await claimSummary.evaluate((el) => {
    const original = el.textContent;
    el.textContent = "A long fictional airport claim. ".repeat(40);
    const height = el.getBoundingClientRect().height;
    el.textContent = "Claim";
    const line = el.getBoundingClientRect().height;
    el.textContent = original;
    return Math.round(height / line);
  });
  if (lines !== 3) throw Error("Expected three lines in Pyramid, got " + lines);
  await page.click("#example [data-layout=Constellation]");
  await claimSummary.waitFor({ state: "hidden" });
  await page.click("#example [data-layout=Pyramid]");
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
  const verdict = page.locator(".point[data-assessment=Refuted]").first();
  await verdict.press("Enter");
  const badge = page.locator("#inspector .assessment");
  if (
    !(await badge.evaluate((el) => {
      const style = getComputedStyle(el);
      return (
        style.borderTopWidth !== "0px" &&
        style.color !== getComputedStyle(el.parentElement!).color
      );
    }))
  )
    throw Error("Replay verdict lost its badge or assessment color");
  await page.click("#dismiss");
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
  await page.keyboard.press("Escape");
  await page
    .locator("#report[open] #detail:popover-open")
    .waitFor({ state: "hidden" });
  if (
    !(await page
      .locator('#verification [data-node="fact-0"]')
      .evaluate((chip) => chip === document.activeElement))
  )
    throw Error(
      "Closing the inspector did not restore its report citation focus",
    );
  await page.keyboard.press("Escape");
  await page.locator("#report").waitFor({ state: "hidden" });

  // Every event in this fixture has the same timestamp. Stop the clock
  // so the first animation frame cannot finish the replay before inspection.
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1_000));
  const openMenu = () =>
    page.locator("#menu").evaluate((menu: HTMLElement) => menu.showPopover());
  await openMenu();
  await page
    .getByRole("button", { name: "Replay", exact: true })
    .evaluate((button: HTMLButtonElement) => button.click());
  if (await page.locator("#open-report").isVisible())
    throw Error("Starting replay should hide the terminal report");
  await openMenu();
  await page
    .getByRole("button", { name: "End", exact: true })
    .evaluate((button: HTMLButtonElement) => button.click());
  await page.clock.resume();
  await page.locator("#open-report").waitFor();

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.click("#share");
  await page.locator("#sharing[open]").waitFor();
  await page.click("#copy-link");
  await page.waitForFunction(
    () => document.querySelector("#sharing output")?.textContent === "Copied",
  );
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const link = new URL(copied);
  if (!link.hash.startsWith("#run="))
    throw Error("Copied link has no saved investigation");
  await page.goto(new URL("/replay.html" + link.hash, page.url()).href);
  await page.locator("#open-report").waitFor();

  await page.click("#node-claim");
  await page.locator("#inspector blockquote").first().waitFor();
  await page.click("#more");
  await page.click(".method-link");
  await page.locator("#methodology").waitFor();
  await page.goBack();
  await page.locator("#node-claim").waitFor();
  const backPreservedPin = await page
    .locator("#inspector blockquote")
    .first()
    .isVisible();
  await page.evaluate(() => {
    location.hash = "#run=broken";
  });
  await page.waitForFunction(
    () => document.getElementById("import-error")?.textContent,
  );
  if (
    !(await page.isVisible("#import-error")) ||
    (await page.isVisible("#node-claim"))
  )
    throw Error("Broken replay link left the prior archive on screen");
  if (!backPreservedPin)
    throw Error("Returning to the same replay link discarded the pinned claim");
  await page
    .locator("#archive-file")
    .setInputFiles("checks/fixtures/completed-replay.json");
  await page.locator("#open-report").waitFor();
  if (new URL(page.url()).hash.startsWith("#run="))
    throw Error("Manual import kept an unrelated replay link");
  return "passed";
};
