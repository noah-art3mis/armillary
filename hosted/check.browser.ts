// Run in a fresh browser against the isolated hosted preview.
import type { Page } from "playwright-core";

export default async (page: Page) => {
  const check = (ok: unknown, message: string) => {
    if (!ok) throw Error(message);
  };
  await page.goto(new URL("/", page.url()).href);
  await page.waitForSelector("#begin");
  await page.waitForSelector("#funding-button[title]");
  await page.click("#more");
  check(
    await page.isVisible("#advanced summary"),
    "Missing Advanced menu on hosted home",
  );
  await page.keyboard.press("Escape");
  check(
    (await page.innerText("#funding-button")).trim() === "Settings",
    "Settings must have a stable name",
  );
  await page.click("#more");
  await page.click(".method-link");
  const outline = page.locator("#method-outline");
  await outline.waitFor();
  await outline.getByText("What needs checking?", { exact: true }).click();
  const map = (await page.locator("#methodology .map").boundingBox())!;
  const row = (await page.locator("#methodology .control-row").boundingBox())!;
  check(
    (await outline.boundingBox())!.x >= map.x + map.width &&
      Math.abs(row.x + row.width / 2 - map.x - map.width / 2) < 1,
    "Align layout controls over the graph and outline on right",
  );
  const paper = page
    .locator("#methodology .point")
    .filter({ hasText: "DnDScore" });
  await paper.hover();
  check(
    await page.isVisible("#citation-preview h3"),
    "Missing method paper hover",
  );
  await paper.click();
  check(
    !(await page.locator("#enlarge, #reading").count()),
    "Unexpected expand action",
  );
  await page.waitForSelector("#methodology #detail");
  await page.click("#dismiss");
  const desktop = page.viewportSize();
  if (!desktop) throw Error("Hosted browser has no viewport");
  await page.setViewportSize({ width: 390, height: 850 });
  await page.click("#method-toggle");
  await outline.getByText("Keeping facts in context", { exact: true }).click();
  await outline.waitFor({ state: "hidden" });
  await page.click("#methodology [data-layout=Constellation]");
  const camera = (await page
    .locator("#methodology .method-camera")
    .boundingBox())!;
  check(
    (await paper.isVisible()) && camera.y + camera.height <= 850,
    `Mobile outline should leave graph controls visible at ${camera.y + camera.height}`,
  );
  await page.setViewportSize(desktop);
  await page.click("#methodology > a");
  await page.click("#home-library");
  await page.waitForSelector("#saved[open]");
  const importCase = page.locator("#saved #import-case");
  check(
    (await importCase.isVisible()) && !(await page.isVisible("#export-all")),
    "Empty library should allow import without offering an export",
  );
  const chooseCase = async (
    file: string | { name: string; mimeType: string; buffer: Buffer },
  ) => {
    // Keep the native file chooser from interrupting playwright-cli.
    const opened = await importCase.evaluate((button: HTMLButtonElement) => {
      let clicked = false;
      document.getElementById("archive")!.addEventListener(
        "click",
        (event) => {
          event.preventDefault();
          clicked = true;
        },
        { once: true },
      );
      button.click();
      return clicked;
    });
    check(opened, "Import should open the case file picker");
    await page.setInputFiles("#archive", file);
  };
  await chooseCase({
    name: "case.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await page
    .locator("#backup [role=alert]")
    .filter({ hasText: "Choose a saved" })
    .waitFor();
  await page.keyboard.press("Escape");
  check(
    (await page
      .locator("#home :is(#budget,#provider,#search-provider)")
      .count()) === 0,
    "Draft controls still on home",
  );
  await page.fill("#claim", "A saved draft");
  await page.click("#funding-button");
  check(
    (await page
      .locator("#settings :is(#budget,#provider,#search-provider):visible")
      .count()) === 3,
    "Missing settings controls",
  );
  for (const [picker, key] of [
    ["provider", "openrouter-key"],
    ["search-provider", "exa-key"],
  ]) {
    check(
      await page
        .locator(`#settings section:has(> #${picker}) #${key}`)
        .isVisible(),
      "Provider missing its API key",
    );
  }
  const trigger = page.locator("#search-provider");
  check(
    await trigger.evaluate(
      (el: HTMLButtonElement) =>
        el.matches('button[aria-haspopup="dialog"]') && el.value === "exa",
    ),
    "Expected an Exa dialog trigger",
  );
  await trigger.click();
  const active = page.locator(
    '#search-providers[open] button[data-provider="exa"][aria-pressed="true"]',
  );
  check(await active.isEnabled(), "Exa must be selectable");
  await active.click();
  check(
    await trigger.evaluate(
      (el: HTMLButtonElement) =>
        el === document.activeElement && el.value === "exa",
    ),
    "Selection must restore focus and preserve Exa",
  );
  check(
    await page
      .locator("#browse-averitec")
      .evaluate((el: HTMLElement) => !el.hidden),
    "Missing benchmark browser",
  );
  await page.click("#close-settings");
  check(
    (await page.inputValue("#claim")) === "A saved draft",
    "Settings lost draft",
  );
  await page.fill("#claim", "");
  await page.route("**/api/config", async (route) => {
    const response = await route.fetch();
    const json = await response.json();

    json.hosted.email = "signed-in@example.org";
    await route.fulfill({ response, json });
  });
  await page.route("https://huggingface.co/**", (route) =>
    route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: [
        {
          claim: "North Bay Airport closed.",
          claim_date: "12-5-2025",
          label: "Refuted",
        },
      ],
    }),
  );
  await page.reload();
  await page.waitForSelector("#funding-button[title]");
  await page.click("#home-library");
  await page.waitForSelector("#saved[open]");
  check(
    !(await page.isVisible("#guest-history")),
    "Signed-in users see guest warning",
  );
  await page.click("#close-saved");
  await page.click("#more");
  await page.click("#advanced summary");
  await page.locator("#benchmark-provider").waitFor();
  await page.click("#browse-averitec");
  await page
    .getByRole("button", { name: "Use as example", exact: true })
    .first()
    .click();
  await page.waitForSelector("#sample-id");
  check(
    (await page.inputValue("#claim")) === "North Bay Airport closed." &&
      (await page.getAttribute("#sample-id", "data-id")) === "averitec-0",
    "Lost hosted sample identity",
  );
  let sample: { sampleId?: string; endPublishedDate?: string } = {};
  await page.route(
    "**/api/cases",
    async (route) => {
      sample = route.request().postDataJSON();
      await route.fulfill({ status: 400, json: { error: "Fixture" } });
    },
    { times: 1 },
  );
  await page.click("#begin");
  await page.locator("#error").waitFor();
  check(
    sample.sampleId === "averitec-0" &&
      sample.endPublishedDate === "2025-05-13T00:00:00.000Z" &&
      !JSON.stringify(sample).includes("Refuted"),
    "Sample identity, cutoff or answer separation failed",
  );
  await page.unroute("**/api/config");
  await page.unroute("https://huggingface.co/**");
  await page.reload();
  await page.waitForSelector("#funding-button[title]");
  check(
    await page.isVisible("#funding-button"),
    "Missing guest credit information",
  );
  check(
    !(await page.isVisible("#account-action")),
    "Unexpected sign in button",
  );
  check(
    (await page.innerText("#allowance")).includes("3"),
    "Missing remaining credits",
  );
  check(
    (await page.isVisible("#home-brand .beta-label")) &&
      (await page.isVisible("footer#home-footer #allowance")),
    "Missing Beta chip or usage footer",
  );
  check(
    (await page.isVisible('#home-footer a[href="https://simulacro.tech"]')) &&
      (await page.isVisible(
        '#home-footer a[href="https://github.com/noah-art3mis/armillary"]',
      )),
    "Missing project links",
  );
  check(
    !(await page.locator("#airport,#feedback,#try-airport").count()),
    "Obsolete menu actions",
  );
  check(
    (await page.isVisible("#open-privacy")) &&
      (await page.locator("#openrouter-key[type=password]").count()) === 1,
    "Missing Privacy dialog trigger or OpenRouter key input",
  );
  await page.click("#open-privacy");
  check(
    (await page.innerText("dialog#privacy[open]")).includes("IP address"),
    "Missing data disclosure",
  );
  await page.click("#close-privacy");
  await page.locator("#privacy").waitFor({ state: "hidden" });
  await page.click("#open-privacy");
  await page.keyboard.press("Escape");
  await page.click("#funding-button");
  await page.click("#provider");
  check(
    (await page.locator("#models tbody tr").count()) === 1,
    "Unfunded premium models shown",
  );
  await page.keyboard.press("Escape");
  await page.fill("#openrouter-key", "discard-me");
  await page.keyboard.press("Escape");
  await page.click("#funding-button");
  check(!(await page.inputValue("#openrouter-key")), "Retained unsaved key");
  const hold = Promise.withResolvers<void>();
  await page.route(
    "**/api/keys",
    async (route) => {
      await hold.promise;
      await route.abort();
    },
    { times: 1 },
  );
  await page.fill("#openrouter-key", "fictional");
  await page.click("#save-openrouter");
  const locked =
    (await page.isDisabled("#openrouter-key")) &&
    !(await page.inputValue("#openrouter-key"));
  hold.resolve();
  check(locked, "Hosted key remained editable or retained during verification");
  await page.waitForSelector("#openrouter-key:enabled");
  await page.fill("#openrouter-key", "placeholder-router");
  await page.click("#save-openrouter");
  await page.waitForSelector("#forget-openrouter");
  await page.reload();
  await page.waitForSelector("#funding-button[title]");
  check(
    (await page.isVisible("#funding-summary")) &&
      (await page.innerText("#funding-summary")).includes(
        "OpenRouter · My credits",
      ),
    "Lost OpenRouter key",
  );
  await page.click("#funding-button");
  check(!(await page.inputValue("#openrouter-key")), "Credential exposed");
  await page.click("#forget-openrouter");
  await page.waitForSelector("#save-openrouter");
  await page.fill("#exa-key", "placeholder-exa");
  await page.click("#save-exa");
  await page.waitForSelector("#forget-exa");
  await page.reload();
  await page.waitForSelector("#funding-button[title]");
  check(
    (await page.isVisible("#funding-summary")) &&
      (await page.innerText("#funding-summary")).includes("Exa · My credits"),
    "Lost personal search funding",
  );
  await page.click("#funding-button");
  check(
    !(await page.inputValue("#exa-key")),
    "Credential returned to the browser",
  );
  await page.keyboard.press("Escape");
  await page.click("#funding-button");
  await page.check("#exa-guest");
  await page.waitForSelector("#funding-summary", { state: "hidden" });
  await page.uncheck("#exa-guest");
  await page.waitForSelector("#funding-summary");
  await page.click("#close-settings");
  await page.locator("#settings").waitFor({ state: "hidden" });
  check(
    (await page.innerText("#funding-summary")) ===
      "OpenRouter · Guest / Exa · My credits",
    "Stale payment choices",
  );
  const submission: { funding?: { exa?: string; openrouter?: string } } = {};
  await page.route(
    "**/api/cases",
    async (route) => {
      submission.funding = route.request().postDataJSON().funding;
      await route.fulfill({ status: 400, json: { error: "Fixture" } });
    },
    { times: 1 },
  );
  await page.fill("#claim", "North Bay Airport closed.");
  await page.click("#begin");
  await page.locator("#error").waitFor();
  const submitted = submission.funding;
  check(
    submitted?.exa === "personal" && submitted?.openrouter === "guest",
    "Unexpected mixed funding",
  );
  await page.click("#funding-button");
  await page.click("#forget-exa");
  await page.waitForSelector("#save-exa");
  await page.keyboard.press("Escape");
  await page.click("#more");
  check(!(await page.isVisible("#show-tokens")), "Hosted debug menu visible");
  await page.keyboard.press("Escape");
  {
    const origin = new URL(page.url()).origin;
    const result = await page.request.post(origin + "/api/cases", {
      headers: { origin },
      data: { provider: "airport" },
    });
    if (!result.ok()) throw Error("Airport setup failed");
    const { id, start } = await result.json();
    await page.request.get(
      origin +
        "/api/cases/" +
        id +
        "/events" +
        (start ? "?start=" + start : ""),
    );
    await page.goto(origin + "/#case=" + id);
    await page.waitForSelector("#status strong");
    const state = await (
      await page.request.get(origin + "/api/cases/" + id)
    ).json();
    state.sampleId = "averitec-0";
    await page.route("**/api/cases/" + id, (route) =>
      route.fulfill({ json: state }),
    );
    let attempts = 0;
    const stalled = Promise.withResolvers<import("playwright-core").Route>();
    await page.route("https://huggingface.co/**", (route) => {
      if (++attempts === 1) {
        stalled.resolve(route);
        return;
      }
      return route.fulfill({
        status: attempts === 2 ? 503 : 200,
        headers: { "access-control-allow-origin": "*" },
        json: [{ claim: state.title, label: "Reference label" }],
      });
    });
    await page.reload();
    await page.click("#open-report");
    const compare = page
      .locator("#report details summary")
      .filter({ hasText: "Compare with AVeriTeC" });
    await compare.click();
    const stalledRoute = await stalled.promise;
    await page.keyboard.press("Escape");
    await stalledRoute.abort();
    await page.click("#open-report");
    check(
      !(await compare.evaluate(
        (node) =>
          node.parentElement instanceof HTMLDetailsElement &&
          node.parentElement.open,
      )),
      "Closing the report retained a pending comparison",
    );
    await compare.click();
    await page.getByText("Reference unavailable.", { exact: true }).waitFor();
    await compare.click();
    await compare.click();
    await page
      .getByText("AVeriTeC · Reference label", { exact: true })
      .waitFor();
    check(
      await page.isVisible('#report a[href*="creativecommons.org"]'),
      "Missing licence",
    );
    await page.keyboard.press("Escape");
    await page.locator("#node-claim").hover();
    await page.click("#citation-preview [data-pin]");
    await page.waitForSelector(".pinned-card");
    await page.click(".pinned-card .close");
  }
  check(
    (await page.innerText("#status")) === "Refuted",
    "Airport fixture failed",
  );
  await page.click("#more");
  await page
    .locator("#copy-link")
    .filter({ hasText: "private case link" })
    .waitFor();

  await page.click("#advanced summary");
  await page.waitForSelector("#advanced[open] #download");
  await page.click("#settings-toggle");
  await page.waitForSelector("#settings[open]");
  check(
    (await page
      .locator("#settings :is(#provider,#search-provider,#budget):visible")
      .count()) === 0,
    "Draft settings on active case",
  );
  check(!(await page.isVisible("#account-email")), "Unexpected email input");
  await page.keyboard.press("Escape");
  await page.click("#more");
  const exported = page.waitForEvent("download");
  await page.click("#save");
  const caseFile = await (await exported).path();
  await page.click("#more");
  await page.click("#menu-library");
  await page.waitForSelector("#guest-history");
  const download = page.waitForEvent("download");
  await page.click("#export-all");
  const result = await download;
  check(
    result.suggestedFilename() === "armillary.zip" && !(await result.failure()),
    "Download failed",
  );
  await page.click("#close-saved");
  await page.route("**/api/cases", (route) => route.abort(), { times: 1 });
  await page.click("#more");
  await Promise.all([
    page.waitForEvent("requestfailed", (req) =>
      req.url().endsWith("/api/cases"),
    ),
    page.click("#menu-library"),
  ]);
  check(
    await page.isVisible("#saved #import-case"),
    "Failed list blocked local import",
  );
  await page
    .locator("#list-error")
    .filter({ hasText: "Check your connection" })
    .waitFor();
  check(
    !(await page.isVisible("#export-all")) &&
      !(await page.locator("#cases a").count()),
    "Stale cases after failure",
  );
  await chooseCase(caseFile);
  await page.waitForURL("**/#archive");
  await page.locator("#saved").waitFor({ state: "hidden" });
  await page.getByText("Read-only archive", { exact: true }).first().waitFor();
  await page.goto(new URL("/", page.url()).href);
  await page.fill("#claim", "Keep this draft");
  const another = await page.context().newPage();
  await another.goto(page.url());
  await page.route("**/api/config", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.hosted.usage.remaining = 0;
    json.hosted.usage.sponsored = false;
    await route.fulfill({ response, json });
  });
  const response = page.waitForResponse((resp) =>
    resp.url().endsWith("/api/config"),
  );
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await response;
  await another.close();
  await page.waitForSelector("#guest-options");
  check(
    (await page.inputValue("#claim")) === "Keep this draft",
    "Focus reset the draft",
  );
  check(
    (await page.innerText("#use-keys")).includes("Use my keys"),
    "Missing personal credits option",
  );
  await page.click("#use-keys");
  await page.waitForSelector("#settings[open]");
  await page.keyboard.press("Escape");
  check(
    !(await page.innerText("#guest-options")).includes("example"),
    "Unavailable demo offered",
  );
  await page.unroute("**/api/config");
  await page.route("**/api/config", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.hosted.accounts = true;
    await route.fulfill({ response, json });
  });
  await page.reload();
  await page.waitForSelector("#account-action");
  const pending = Promise.withResolvers<void>();
  await page.route("**/api/config", async (route) => {
    await pending.promise;
    await route.continue();
  });
  const request = page.waitForRequest("**/api/config");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await request;
  try {
    await page.click("#account-action");
    check(
      await page.isVisible("#account-email"),
      "Sign in blocked during focus refresh",
    );
  } finally {
    pending.resolve();
  }
  await page.unrouteAll({ behavior: "wait" });
  return "Hosted passed";
};
