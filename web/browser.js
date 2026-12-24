// Run the function with playwright-cli run-code on the local app.
// The HTTP boundary is replaced before the first case is submitted.
async (page) => {
  const claim = "On 12 May, North Bay Airport closed to all flights.";
  const item = (id, type, title, parent, extra) => ({
    id,
    type,
    title,
    parent,
    ...extra,
    at: "2026-05-12T12:00:00Z",
  });
  const data = {
    id: "north",
    provider: "openrouter",
    modelId: "openai/gpt-6-luna",
    budget: 1,
    title: claim,
    status: "done",
    cost: 0.031,
    modelCost: 0.024,
    tokens: 500,
    searchProvider: "exa",
    revision: 1,
    events: [
      item("main", "claim", claim),
      item("cargo", "question", "Did cargo flights depart?", "main", {
        detail:
          "The claim concerns all flights. One departure would disprove it.",
      }),
      item("lookup", "search", "Look up 12 May departures", "cargo", {
        query: "North Bay departures",
        actor: "reader",
        status: "complete",
        cost: 0.007,
        results: [
          {
            title: "Departures by flight",
            url: "https://example.org/list",
            text: "| Departure table | |\n| --- | --- |\n| All times local | |\n| Gate | **B**<sup>[1]</sup> |\n\n<img src=x onerror=alert(1)> [unsafe](javascript:alert(1))\n\n| Flight | Time |\n|---|---|\n| NB24 | Noon |",
          },
        ],
        cases: ["prior"],
      }),
      item("source", "source", "Airport departure log", "lookup", {
        detail:
          "Before ".repeat(100) +
          "Cargo flight NB24 departed at noon on 12 May." +
          " After".repeat(100),
        url: "https://example.org/airport/flight-log",
        original: "/api/cases/abc/original/e2",
        quote: "Cargo flight NB24 departed at noon on 12 May.",
        locator: "12 May",
      }),
      item("passage", "passage", "Noon departure", "source", {
        quote: "Cargo flight NB24 departed at noon on 12 May.",
      }),
      item("fact", "finding", "A cargo flight took off at noon", "source", {
        relation: "contradicts",
        actor: "investigator",
        stance: "Unsupported",
        links: ["passage", "second"],
        detail:
          "The departure rules out a closure to all flights [passage]. " +
          "North Bay cargo records. ".repeat(12),
      }),
      item("second", "passage", "Departure time", "source", {
        quote: "at noon",
      }),
      item("dispatch", "lead", "Check the dispatch log", "cargo", {
        status: "open",
      }),
      item("roster", "lead", "Read the roster", "cargo", { status: "pursued" }),
      item("photo", "source", "Notice image", "main", {
        mime: "image/png",
        original: "/api/cases/abc/original/e1",
        regions: [{ location: "Top" }, { location: "Bottom" }],
      }),
      item(
        "report",
        "report",
        "Verdict: claim refuted – cargo flights continued",
        "main",
        {
          classification: "Refuted",
          detail:
            "## Answer\nNorth Bay stayed open [passage, second]. Check: (1) **cargo** flights; (2) passenger records.\n\n<img src=x onerror=alert(1)>",
          links: ["source", "fact"],
        },
      ),
    ],
  };
  const requests = [];
  const deletions = [];
  const saved = {
    id: "old",
    title: "Old case",
    graph: [
      [-1, "Main claim", null],
      [0, "Finding", "supports"],
      [0, "Finding", "contradicts"],
    ],
    status: "done",
    updatedAt: data.events[0].at,
  };
  let cases = [saved];
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    if (req.method() === "GET" && req.url().endsWith("/api/cases"))
      return route.fulfill({ json: cases });
    if (req.method() === "DELETE") {
      deletions.push(req.url());
      cases = [];
      return route.fulfill({ status: 204 });
    }
    if (req.url().endsWith("/multifc-dev"))
      return route.fulfill({
        json: [
          {
            id: "multifc-dev-bay",
            claim: "Bay development",
            metadata: { checker: "Lee", categories: "['travel', 'flights']" },
          },
        ],
      });
    if (req.url().endsWith("/multifc-dev/bay"))
      return route.fulfill({
        json: { claim: "Bay development", label: "Mostly true" },
      });
    if (req.url().endsWith("/druid"))
      return route.fulfill({
        json: [
          {
            id: "druid-bay_1",
            claim: "Airport open",
            metadata: { passages: 3 },
          },
        ],
      });
    if (req.url().endsWith("/druid/bay_1"))
      return route.fulfill({
        json: {
          claim: "Airport open",
          label: "Half True",
          evidence: [
            {
              text: "Cargo only",
              relevant: true,
              stance: "insufficient-supports",
            },
          ],
        },
      });
    if (req.url().endsWith("/averitec/17"))
      return route.fulfill({
        json: {
          claim,
          label: "Refuted",
          justification: "Cargo flights continued.",
          questions: [
            {
              question: "Any flights?",
              answers: [
                {
                  answer: "Yes",
                  source_url: "https://example.org/log",
                  cached_source_url: "javascript:alert(1)",
                },
              ],
            },
          ],
        },
      });
    if (req.url().endsWith("/averitec"))
      return route.fulfill({
        json: [
          {
            claim: "Other fictional case",
            id: "averitec-3",
            metadata: { formats: [] },
          },
          {
            claim,
            id: "averitec-17",
            metadata: {
              speaker: "Pat",
              location: "CA",
              reportingSource: "Bay News",
              types: ["Numerical Claim"],
              strategies: ["Consultation"],
              reannotation: false,
              answerTypes: ["Boolean", "Extractive"],
              formats: ["Video", "PDF"],
            },
            endPublishedDate: "2025-05-13T00:00:00.000Z",
          },
        ],
      });
    if (req.method() === "POST") {
      requests.push(req.postDataJSON());
      cases = [{ ...saved, id: data.id, title: data.title }];
    }
    await route.fulfill({
      json: req.url().endsWith("/config")
        ? {
            searchProviders: [{ id: "exa", label: "Exa", available: true }],
            providers: [
              { id: "openrouter", label: "OpenRouter", available: true },
              {
                id: "unconfigured",
                label: "Unconfigured",
                available: false,
                reason: "Missing provider key.",
              },
              { id: "airport", available: true, label: "Airport" },
            ],
            cases,
          }
        : data,
    });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(page.url().split("#")[0]);

  const problems = [];
  const check = (ok, message) => {
    if (!ok) problems.push(message);
  };
  check(
    !(await page.locator("#activity").count()),
    "Unexpected activity toggle",
  );
  await page.click("#more");
  if (await page.isVisible("#browse-averitec"))
    throw Error("AVeriTeC belongs in Advanced");
  await page.click("#advanced summary");
  if (!(await page.isVisible("#advanced #browse-averitec")))
    throw Error("Missing AVeriTeC menu item");
  await page.click("#browse-averitec");
  if (!(await page.locator("#benchmark-list table").count()))
    throw Error("Missing comparison table");
  await page.locator("#benchmark-list tbody").nth(1).waitFor();
  if (
    (await page
      .locator("#benchmark-list tbody")
      .first()
      .locator("td")
      .nth(7)
      .innerText()) !== "–"
  )
    throw Error("Missing empty format placeholder");
  const cells = page
    .locator("#benchmark-list tbody")
    .nth(1)
    .locator("tr:first-child td");
  for (const value of [
    "Pat",
    "CA",
    "Bay News",
    "Numerical Claim",
    "Consultation",
    "No",
    "Boolean",
    "Extractive",
    "Video",
    "PDF",
  ])
    check(
      (await cells.allInnerTexts()).some((text) => text.includes(value)),
      "Missing metadata " + value,
    );
  const example = page.getByRole("button", {
    name: "Use as example",
    exact: true,
  });
  const full = page.getByRole("button", {
    name: "Full reference",
    exact: true,
  });
  if (!(await page.getByRole("columnheader", { name: "Options" }).count()))
    throw Error("Missing Options column");
  check(
    await example
      .first()
      .locator("svg")
      .evaluate(
        (svg) => svg.getBoundingClientRect().width === svg.width.baseVal.value,
      ),
    "Action icon squeezed by button padding",
  );
  await page.setViewportSize({ width: 1440, height: 480 });
  await example.nth(1).evaluate((el) => el.scrollIntoView({ block: "end" }));
  await example.nth(1).hover();
  const tipBox = await page.locator("#benchmark-tip").boundingBox(),
    iconBox = await example.nth(1).boundingBox();
  check(
    tipBox.y + tipBox.height <= iconBox.y ||
      tipBox.y >= iconBox.y + iconBox.height,
    "Tooltip covers action",
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await example.first().hover();
  await page
    .getByRole("tooltip")
    .filter({ hasText: "Use as example" })
    .waitFor();
  await full.first().focus();
  await page
    .getByRole("tooltip")
    .filter({ hasText: "Full reference" })
    .waitFor();
  await page.keyboard.press("Escape");
  check(
    (await page.isVisible("#benchmark")) &&
      !(await page.isVisible("#benchmark-tip")),
    "Escape closed browser with tip open",
  );
  await page.uncheck("#benchmark-details");
  check(!(await cells.nth(1).isVisible()), "Details still visible");
  await page.check("#benchmark-details");
  check(
    !(await page.getByText("Cargo flights continued.").count()),
    "Reference visible before reveal",
  );
  const tabs = page.getByRole("tab");
  if (
    (await tabs.allTextContents()).map((s) => s.trim()).join(",") !==
    "AVeriTeC,DRUID,MultiFC"
  )
    throw Error("Expected one tab per dataset");
  const description = page.locator("#benchmark-description");
  async function selected(name, source, phrase) {
    check(
      (await page.getByRole("tab", { name, selected: true }).count()) === 1,
      "Wrong active tab " + name,
    );
    check(
      (await description.innerText()).includes(phrase) &&
        (await description.locator("a").getAttribute("href")).includes(source),
      "Missing description or link for " + name,
    );
  }
  await selected(
    "AVeriTeC",
    "fever.ai",
    "explaining each verdict (dev set only)",
  );
  await tabs.first().press("ArrowRight");
  await selected("DRUID", "copenlu/druid", "contradict a claim (single split)");
  await page.getByText("Airport open", { exact: true }).waitFor();
  check(
    !(await page.getByText("Cargo only").count()),
    "DRUID reference leaked",
  );
  check(
    (await page.getByRole("columnheader", { name: "Passages" }).isVisible()) &&
      (await page.getByRole("cell", { name: "3", exact: true }).isVisible()),
    "DRUID comparison missing",
  );
  const claimText = page.locator("#benchmark-list tbody p").first();
  const claimBox = await claimText.boundingBox();
  await page.mouse.move(claimBox.x + 2, claimBox.y + claimBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(claimBox.x + 50, claimBox.y + claimBox.height / 2);
  await page.mouse.up();
  check(
    (await page.evaluate(() => !!getSelection().toString())) &&
      !(await page.isVisible("#benchmark-reference")),
    "Selecting claim text opened a reference",
  );
  await claimText.click();
  if (!(await page.isVisible("#benchmark-reference")))
    throw Error("Clicking the claim did not open the reference");
  await page.getByText("Cargo only", { exact: true }).waitFor();
  check(
    (await page.innerText("#benchmark-reference")).includes(
      "insufficient-supports",
    ),
    "Missing stance",
  );
  await page.keyboard.press("Escape");
  check(
    await full.evaluate((b) => document.activeElement === b),
    "Lost row focus",
  );
  await page.locator("#benchmark-tip").waitFor({ state: "hidden" });
  await page.getByRole("tab", { name: "MultiFC" }).click();
  await selected(
    "MultiFC",
    "pszemraj/multi_fc",
    "rating system (dev set only)",
  );
  await page.getByText("Bay development", { exact: true }).waitFor();
  check(
    (await page.innerText("#benchmark-count")) === "1 / 1",
    "Expected only MultiFC development cases",
  );
  await page.getByRole("cell", { name: "Lee" }).click();
  await page.getByText("Mostly true", { exact: true }).waitFor();
  await page.click("#close-reference");
  check(
    await page.getByRole("cell", { name: "travel, flights" }).isVisible(),
    "Category list shown as raw data",
  );
  check(
    await page.getByRole("cell", { name: "Lee" }).isVisible(),
    "MultiFC metadata missing",
  );
  await tabs.last().press("Home");
  await selected(
    "AVeriTeC",
    "fever.ai",
    "explaining each verdict (dev set only)",
  );
  await page.locator("#benchmark-list tbody").nth(1).waitFor();
  await page.fill("#benchmark-search", "averitec-17");
  check(
    (await page.locator("#benchmark-list tbody").count()) === 1,
    "Search failed",
  );
  await full.press("Enter");
  await page.getByText("Cargo flights continued.").waitFor();
  check(
    await page.locator("#benchmark-reference:modal").isVisible(),
    "Reference isn't modal",
  );
  check(
    (await page
      .locator('#benchmark-reference a[href="https://example.org/log"]')
      .count()) === 1 &&
      !(await page
        .locator('#benchmark-reference a[href^="javascript:"]')
        .count()),
    "Unsafe or missing source",
  );
  await page.click("#dismiss-reference");
  check(
    (await page.inputValue("#benchmark-search")) === "averitec-17",
    "Search lost on return",
  );
  const shuffle = page.getByRole("button", { name: "Shuffle", exact: true });
  if (!(await shuffle.count())) throw Error("Missing shuffle control");
  check(await shuffle.isDisabled(), "Shuffle enabled for one match");
  await page.fill("#benchmark-search", "averitec-");
  const claims = page.locator("#benchmark-list tbody p");
  const before = await claims.allTextContents();
  await shuffle.click();
  check(
    (await claims.allTextContents()).join("|") ===
      before.toReversed().join("|") &&
      (await page.inputValue("#benchmark-search")) === "averitec-" &&
      (await page.isVisible("#benchmark")) &&
      !(await page.inputValue("#claim")) &&
      !requests.length,
    "Shuffle changed the search or claim, lost a case or left the same order",
  );
  await page.fill("#benchmark-search", "");
  check(
    (await claims.first().innerText()) === before[1],
    "Clearing search lost shuffled order",
  );
  await shuffle.click();
  check(
    (await claims.first().innerText()) === before[0],
    "Repeated shuffle did not reorder cases",
  );
  await page.fill("#benchmark-search", "No such case");
  check(
    await page.isDisabled("#benchmark-shuffle"),
    "Shuffle enabled without matches",
  );
  await page.fill("#benchmark-search", "averitec-3");
  await page.route(
    "**/api/averitec/3",
    (route) => route.fulfill({ status: 404, json: {} }),
    { times: 1 },
  );
  await full.click();
  await page.getByText(/Reference unavailable/).waitFor();
  await page.keyboard.press("Escape");
  await page.route("**/api/averitec/3", (route) =>
    route.fulfill({
      json: { claim: "Other fictional case", label: "Supported" },
    }),
  );
  await full.click();
  await page.waitForSelector("#benchmark-reference strong");
  await page.keyboard.press("Escape");
  await page.fill("#benchmark-search", "averitec-17");
  await example.click();
  check(
    !(await page.isVisible("#benchmark-reference")),
    "Use as example also opened a reference",
  );
  await page.waitForSelector("#sample-id");
  check(
    (await page.innerText("#sample-id")).includes("13/05/2025 00:00 UTC"),
    "Missing Exa date",
  );
  check(
    !requests.length && (await page.inputValue("#claim")) === claim,
    "Selected case did not stay a draft",
  );
  await page.fill("#claim", "My draft");
  await page.click("#context-toggle");
  await page.fill("#source-place", "North Bay");
  await page.setInputFiles("#files", {
    name: "draft.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("North Bay"),
  });

  await page.evaluate(() => (window.confirm = () => false));
  await page.click("#more");
  await page.click("#advanced summary");
  await page.click("#browse-averitec");
  await example.first().click();
  await page.keyboard.press("Escape");
  check(
    (await page.inputValue("#claim")) === "My draft" &&
      !(await page.isVisible("#sample-id")),
    "Draft lost or mislabeled",
  );
  await page.evaluate(() => (window.confirm = () => true));
  await page.click("#more");
  await page.click("#advanced summary");
  await page.click("#browse-averitec");
  await page.fill("#benchmark-search", "averitec-17");
  await example.first().click();
  await page.waitForSelector("#sample-id");
  check(
    (await page.innerText("#sample-id")).startsWith("averitec-17") &&
      (await page.inputValue("#claim")) === claim &&
      !(await page.inputValue("#source-place")) &&
      !(await page.locator("#uploads button").count()) &&
      !requests.length,
    "Example ignored filter, inherited draft context or submitted",
  );
  await page.click("#context-toggle");
  async function chooseModel(provider, index = 0) {
    await page.click("#funding-button");
    await page.click("#provider");
    check(
      (await page.locator('#models [data-provider="openrouter"]').count()) ===
        4,
      "Expected four OpenRouter choices",
    );
    await page
      .locator('#models [data-provider="' + provider + '"]')
      .nth(index)
      .click();
    if (provider !== "unconfigured") await page.click("#close-settings");
  }
  check(
    (await page.locator("#search-provider").evaluate((el) => el.value)) ===
      "exa",
    "Missing Exa search",
  );
  await chooseModel("openrouter");
  if (await page.isVisible("#settings"))
    throw Error("Available provider interrupted selection");
  await chooseModel("unconfigured");
  if (
    !(await page.isVisible("#settings")) ||
    (await page.innerText("#access")) !== "Missing provider key."
  )
    throw Error("Missing setup on unavailable provider selection");
  await page.keyboard.press("Escape");
  await page.fill("#claim", claim);
  if ((await page.innerText("#begin")) !== "Submit")
    throw Error("Submit was replaced for unavailable provider");
  await page.click("#begin");
  if (
    !(await page.isVisible("#settings")) ||
    requests.length ||
    (await page.inputValue("#claim")) !== claim
  )
    throw Error("Unavailable submission lost draft or sent data");
  await page.keyboard.press("Escape");
  await page.fill("#claim", "");
  await chooseModel("openrouter");
  if ((await page.innerText("#begin")) !== "Submit")
    throw Error("Submit missing for available provider");
  await page.click("#more");
  await page.click("#settings-toggle");
  if (await page.innerText("#access"))
    throw Error("Settings show stale requirements");
  await page.click("#close-settings");
  await page.click("#home-library");
  await page.locator("#saved[open] #cases svg circle").first().waitFor();
  const thumbnail = page.locator("#cases svg");
  const fills = await thumbnail
    .locator("circle")
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).fill));
  check(new Set(fills).size === 3, "Missing finding colours in saved graph");
  const dots = await thumbnail
    .locator("circle")
    .evaluateAll((els) =>
      els.map((el) => [el.cx.baseVal.value, el.cy.baseVal.value]),
    );
  if (
    dots.length !== 3 ||
    dots[0][0] === dots[1][0] ||
    dots[1][1] === dots[2][1]
  )
    throw Error("Expected a branching constellation thumbnail");
  if (await page.isVisible("#saved input[type=search]"))
    throw Error("Saved search still visible");
  if ((await page.innerText("#cases a")) !== "Old case")
    throw Error("Saved link includes metadata");
  const bin = page.getByRole("button", { name: "Delete investigation" });
  const panel = page.locator("#delete-case");
  await bin.click();
  await panel.getByText("External copies are not affected.").waitFor();
  if ((await bin.getAttribute("aria-expanded")) !== "true")
    throw Error("Delete control does not indicate the pending investigation");
  await panel.getByText("Cancel").click();
  if (
    deletions.length ||
    (await panel.isVisible()) ||
    (await bin.getAttribute("aria-expanded")) !== "false"
  )
    throw Error("Cancel must dismiss without deleting");
  await bin.click();
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/api/cases")),
    panel.getByRole("button", { name: "Delete" }).click(),
  ]);
  await page.getByText("No saved investigations").waitFor();
  if (deletions.length !== 1 || !deletions[0].endsWith("/api/cases/old"))
    throw Error("Expected only the confirmed investigation to be deleted");
  await page.click("#close-saved");
  check(
    (await page.locator("#provider").evaluate((e) => e.value)) === "openrouter",
    "Deleted case reset provider",
  );
  await chooseModel("openrouter");
  await page.click("#more");
  if (
    await page
      .locator("#claim")
      .evaluate((el) => getComputedStyle(el).resize !== "none")
  )
    throw Error("Textarea resize");
  let release;
  const pending = new Promise((resolve) => (release = resolve));
  await page.route(
    "**/api/averitec",
    async (route) => {
      await pending;
      await route.fulfill({
        status: 503,
        json: { error: "Stale picker error" },
      });
    },
    { times: 1 },
  );
  await page.click("#advanced summary");
  await page.click("#browse-averitec");
  await page.waitForSelector("#benchmark-shuffle:disabled");
  await page.keyboard.press("Escape");
  await page.fill("#claim", claim);
  await page.click("#begin");
  await page.waitForSelector("#node-photo");
  release();
  await page.waitForLoadState("networkidle");
  if (await page.isVisible("#error")) throw Error("Stale picker error");
  if (!(await page.isVisible('[data-event="report"] .report-link')))
    throw Error("Report link missing");
  const question = page.locator('#conversation [data-event="cargo"]');
  check(
    (await question.locator("small svg").isVisible()) &&
      !(await question.locator("summary").count()) &&
      (await question.locator("p.excerpt").isVisible()),
    "Expected type icon and compact question text",
  );
  const checkPreview = async (item) => {
    const more = item.getByRole("button", { name: "Read more" });
    await more.waitFor();
    check(
      await item.evaluate((row) => {
        const link = row.querySelector(".read-more:not([hidden])"),
          text = link.parentElement.querySelector(".excerpt");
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
  await checkPreview(page.locator('#conversation [data-event="fact"]'));
  await page.getByRole("tab", { name: "Nodes" }).click();
  await checkPreview(page.locator(".case-row:has([data-node=fact])"));
  if (
    (await page.locator('summary[data-kind="Leads"] span').innerText()) !==
      "2" ||
    !(await page.innerText("#notes .case-match[data-node=roster]")).includes(
      "pursued",
    ) ||
    (await page.innerText("#notes .case-match[data-node=dispatch]")).includes(
      "pursued",
    )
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
  await page.click('[data-event="report"] .report-link');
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
      (await page.isVisible('#report .report-summary [data-node="report"]')) &&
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
        .locator(".evidence-source .citation[data-node=source]")
        .count()) === 1,
    "Passages not grouped by source",
  );
  check(
    await page.isVisible('.report-entry .report-body [data-node="passage"]'),
    "Finding paragraph lacks its citation",
  );
  check(
    await page.isVisible('[data-event="report"][data-verdict="Refuted"]'),
    "Verdict missing from timeline",
  );
  check(
    (await page.locator("#report[open] ol li").count()) === 2 &&
      (await page.isVisible("#report strong")) &&
      !(await page.locator("#report img").count()),
    "Unsafe or missing list rendering",
  );
  await page.keyboard.press("Escape");
  await page.locator("#node-report").press("Enter");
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
  await page.locator("#node-photo").press("Enter");
  const regions = page.locator("#inspector").getByText("Correct this reading");
  await regions.first().click();
  await page.locator("#message").fill("Keep my draft");
  await page.evaluate(() => (window.confirm = () => false));
  await page.click("#more");
  await page.click("#advanced summary");
  await page.click("#browse-averitec");
  await example.first().click();
  await page.keyboard.press("Escape");
  if ((await page.inputValue("#message")) !== "Keep my draft")
    throw Error("Picker lost message");
  await regions.last().click();
  check(
    (await page.locator("#message").inputValue()) === "Keep my draft",
    "Draft overwritten",
  );
  await page.locator("#message").fill("");
  await page.locator("#dismiss").click();
  if (await page.locator("#intent").count())
    throw Error("Manual classification");
  const toggle = page.locator("#branches-toggle");
  check(
    (await toggle.innerText()).trim() === "Expand all",
    "Missing expand text",
  );
  if (!(await toggle.isVisible())) throw Error("Missing global toggle");
  await toggle.click();
  check(
    (await page.isVisible("#node-lookup")) &&
      (await toggle.innerText()).trim() === "Collapse all" &&
      (await toggle.getAttribute("aria-label")) === "Collapse all branches",
    "Global expansion failed",
  );
  await toggle.click();
  check(
    !(await page.isVisible("#node-lookup")) &&
      (await toggle.getAttribute("aria-label")) === "Expand all branches",
    "Global collapse failed",
  );
  await page.locator("#node-cargo").press("Enter");
  await page.locator("#expand").click();
  await page.locator("#node-lookup").waitFor();
  if (!(await page.isVisible("#branches-toggle")))
    throw Error("Missing collapse all");
  await page.locator("#node-lookup").press("Enter");
  await page.click("#branches-toggle");
  check(
    !(await page.isVisible("#node-lookup")) &&
      (await page.isEnabled("#branches-toggle")) &&
      (await page.innerText("#detail-title")) === "Did cargo flights depart?",
    "Collapse all lost the active question",
  );
  await page.click("#expand");
  await page.locator("#node-lookup").waitFor();
  await page.locator("#dismiss").click();
  await page.locator("#node-lookup").press("Enter");
  check(
    (await page.innerText("#inspector > small:first-child")) ===
      "#03 · Search · $0.007",
    "Expected numbered search and cost without the internal actor",
  );
  check(
    await page.locator('#inspector a[href="https://example.org/list"]').count(),
    "Missing search links",
  );
  check(
    (await page.locator("#inspector table").count()) === 2 &&
      (await page.locator("#inspector caption").innerText()) ===
        "Departure table" &&
      (await page.locator('#inspector td[colspan="2"]').innerText()) ===
        "All times local" &&
      (await page.locator("#inspector td strong").innerText()) === "B" &&
      (await page.locator("#inspector sup").innerText()) === "[1]" &&
      (await page.locator("#inspector thead th").count()) === 2 &&
      !(await page
        .locator('#inspector img,#inspector a[href^="javascript:"]')
        .count()),
    "Search card lost safe Markdown tables",
  );
  check(
    await page.locator('#inspector a[href="#case=prior"]').count(),
    "Missing prior case links",
  );
  await page.locator("#dismiss").click();
  check(
    !(await page.isVisible("#citation-preview")),
    "Closing an inspector opened a preview under the stationary pointer",
  );
  await page.locator("#node-passage").press("Enter");
  check(
    await page.locator("#inspector mark").count(),
    "Missing evidence highlight",
  );
  check(
    (await page.innerText("#inspector p")).length === 480,
    "Unbounded passage",
  );
  await page.locator("#dismiss").click();
  await page.locator("#node-source").press("Enter");
  check(
    await page.locator("#inspector").evaluate((el) => {
      const content = el.querySelector(".report-body");
      const links = [...el.querySelectorAll("a")];
      return (
        links.length === 2 &&
        links.every(
          (a) =>
            a.compareDocumentPosition(content) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        )
      );
    }),
    "Source actions must precede the saved text",
  );
  await page.locator("#message").fill("Check the dispatch log");
  await page.locator("#dismiss").click();
  await page.locator("#node-fact").press("Enter");
  check(
    (await page.locator("#inspector").innerText()).includes("contradicts"),
    "Finding lacks relationship",
  );
  check(
    (await page.innerText("#inspector > small:first-child")).endsWith(
      " · Finding · contradicts",
    ),
    "Keep actor and assessment out of the finding header",
  );
  check(
    !(await page.locator("#enlarge, #reading").count()),
    "Redundant expansion action",
  );
  check(
    (await page.locator("#inspector").innerText()).includes("Unsupported"),
    "Missing stance",
  );
  await Promise.all([
    page.locator("#send").click(),
    page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/cases/north") && r.request().method() === "POST",
    ),
  ]);
  if (requests[1]?.target !== "source") throw Error("Draft target moved");
  await page.reload();
  await page.locator("#node-source").press("Enter");
  await page.getByRole("link", { name: "Original ↗" }).waitFor();
  await page.locator("#dismiss").click();
  await page.locator("#notes-close").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("#node-cargo").press("Enter");
  await page.locator("#notes-toggle").click();
  await page.locator("#message").fill("#04 Check the date");
  await page.locator("#message").press("Shift+Enter");
  check(
    (await page.inputValue("#message")).includes("\n"),
    "Shift+Enter lost the line break",
  );
  await Promise.all([
    page.locator("#message").press("Enter"),
    page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/cases/north") && r.request().method() === "POST",
    ),
  ]);
  if (requests[2]?.target !== "source" || requests[2].action !== "message")
    throw Error("Correction lost its target");
  await page.locator("#symbol").click();
  await page.locator("#claim").fill(claim);
  if (await page.isHidden("#source-date")) await page.click("#context-toggle");
  await page.fill("#source-date", "31/02/2025 22:15");
  await page.click("#begin");
  check(
    (await page.innerText("#error")).includes("DD/MM/YYYY"),
    "Missing invalid time message",
  );
  await page.fill("#source-date", "12/05/2025 22:15");
  await page.click("#context-toggle");
  await page.locator("#files").setInputFiles({
    name: "note.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("abc"),
  });
  async function setBudget(value) {
    await page.click("#funding-button");
    await page.fill("#budget", value);
    await page.click("#close-settings");
  }
  await setBudget("0.5");

  Object.assign(data, {
    provider: "openrouter",
    status: "failed",
    failure: { code: "internal" },
    failures: [
      {
        code: "internal",
        incidentId: "fictional-incident",
        at: "2026-05-12T12:00:00Z",
      },
    ],
    budget: 0.5,
    uncertain: true,
  });
  await page.evaluate(() => {
    const read = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (file) {
      window.finishRead = () => read.call(this, file);
    };
  });
  await page.locator("#claim").press("Shift+Enter");
  check(
    (await page.inputValue("#claim")).includes("\n"),
    "Missing multiline draft",
  );
  await page.locator("#claim").press("Enter");
  await chooseModel("openrouter", 1);
  check(
    await page.locator("#begin").isDisabled(),
    "Provider change enabled duplicate submission",
  );
  await setBudget("2");
  await page.locator("#claim").fill("Next claim");
  await page.evaluate(() => window.finishRead());

  await page.locator("#node-main").waitFor();
  check(
    (await page.innerText("#status")).includes("Investigation interrupted") &&
      !(await page.isVisible("#error")),
    "Interruption should use the status row",
  );
  if (await page.isHidden("#notes")) await page.click("#notes-toggle");
  check(
    (await page.innerText("#conversation")).includes("fictional-incident"),
    "Missing failure history",
  );
  const incident = page
    .locator("#conversation article")
    .filter({ hasText: "fictional-incident" });
  check(
    await incident.evaluate((row) => {
      const parts = Array.from(row.children, (el) =>
        el.getBoundingClientRect(),
      );
      return parts.every((r, i) => !i || r.top >= parts[i - 1].bottom);
    }),
    "Incident details overlap",
  );
  if (
    requests[3].endPublishedDate !==
      (await page.evaluate(() => new Date("2025-05-12T22:15").toISOString())) ||
    requests[3].provider !== "openrouter" ||
    requests[3].modelId !== "deepseek/deepseek-v4.1-flash-1214" ||
    requests[3].searchProvider !== "exa" ||
    requests[3].budget !== 0.5 ||
    requests[3].files[0].data !== "YWJj"
  )
    problems.push("Submission lost file or budget");
  await page.locator("#notes-close").click();
  await page.locator("#zoom-in").click();
  if (await page.evaluate(() => "held" in window))
    throw Error("Zoom wrote camera state to window");
  await page.locator("#symbol").click();
  await page.locator("#claim").waitFor();
  check(
    (await page.locator("#claim").inputValue()) === "Next claim",
    "Cleared new draft",
  );
  await page.click("#home-library");
  await page.locator("#cases a").click();
  await page.locator("#node-main").waitFor();

  await page.locator("#node-main").waitFor();
  check(
    (await page.locator("#spent").innerText()).includes("charge unconfirmed"),
    "Missing unknown cost warning",
  );
  if (
    (await page.locator("#change-budget").isVisible()) &&
    (await page.getByRole("button", { name: "Resume" }).isVisible())
  ) {
    await page.locator("#change-budget").click();
    await page.locator("#amount").fill("1.5");
    await page.getByRole("button", { name: "Apply" }).click();
    await page.click("#more");
    await page.click("#replay");
    await page.locator("#end").click();
    await Promise.all([
      page.locator("#run").click(),
      page.waitForResponse((r) => r.request().method() === "POST"),
    ]);
    check(
      requests.at(-1).budget === 1.5 && requests.at(-1).action === "resume",
      "Failed resume lost budget",
    );
  } else problems.push("Failed case cannot resume with new budget");
  await page.evaluate(() => {
    window.EventSource = class {
      constructor(url) {
        window.stream = this;
        window.streamUrl = url;
      }
      close() {
        this.closed = true;
      }
    };
  });
  Object.assign(data, { status: "running", start: "ticket?", revision: 2 });
  await page.locator("#symbol").click();
  await page.fill("#claim", claim);
  await page.click("#begin");
  await page.locator("#node-main").waitFor();
  check(
    (await page.evaluate(() => window.streamUrl)) ===
      "/api/cases/north/events?start=ticket%3F",
    "Missing start ticket",
  );
  // A slow return animation must not keep the investigator running.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const hold = await page.addStyleTag({
    content:
      ".star-flight.returning { animation-play-state: paused !important; }",
  });
  await page.click("#symbol");
  await page.locator(".star-flight.returning").waitFor({ state: "attached" });
  if (!(await page.evaluate(() => window.stream.closed)))
    throw Error("Investigation still connected during return home");
  const zoom = page.locator("#zoom-in");
  if (
    await zoom.evaluate((button) => {
      button.focus();
      return document.activeElement === button;
    })
  )
    throw Error("Outgoing case still accepts keyboard focus");
  await hold.evaluate((el) => el.remove());
  await page.locator("#home").waitFor();
  check(
    await page.evaluate(() =>
      document
        .querySelector(".star-flight.returning")
        ?.getAnimations()
        .some((a) => a.playState === "running"),
    ),
    "Home appears without a fade",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.fill("#claim", claim);
  await page.click("#begin");
  await page.locator("#node-main").waitFor();
  await page.setViewportSize({ width: 1440, height: 900 });
  if (await page.isVisible("#message")) await page.click("#notes-close");
  await page.click("#example [data-layout=Constellation]");

  await page.waitForSelector(".map:not([data-moving])");
  const point = await page.locator("#node-cargo").elementHandle();
  const box = await point.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2);
  await page.evaluate(
    (next) => window.stream.onmessage({ data: JSON.stringify(next) }),
    data,
  );
  await page.mouse.move(box.x + box.width / 2 + 55, box.y + box.height / 2);
  check(await point.evaluate((p) => p.isConnected), "Stream interrupted drag");
  await page.mouse.up();
  await page.locator("#notes-toggle").click();
  await page.locator("#message").fill("Check bulletin");
  await page.route("**/api/cases/north", async (route) => {
    await page.evaluate(
      (next) => window.stream.onmessage({ data: JSON.stringify(next) }),
      { ...data, status: "done", revision: 3 },
    );
    await route.fulfill({ json: data });
  });
  await page.locator("#send").click();
  await page.waitForFunction(() => !document.getElementById("send").disabled);
  check(
    (await page.locator("#status").innerText()).includes("Refuted"),
    "Stale POST rolled back terminal snapshot",
  );
  await page.route("**/api/cases/north", (route) =>
    route.fulfill({
      json: {
        ...data,
        status: "incomplete",
        events: [
          item("publisher", "search", "Look for the schedule", "main", {
            results: [
              {
                url: "https://time.example/",
                title: "News",
                text: "[Earlier](https://skywire.example/schedule)",
              },
              { url: "https://new.example/", title: "Short name" },
              { url: "https://newbay.example/", title: "Airport" },
              { url: "https://skywire.example/schedule", title: "Schedule" },
            ],
          }),
          ...data.events.map((e) =>
            e.type === "report" ? { ...e, status: "outdated" } : e,
          ),
          item("asked", "message", "Why?", "main", {
            actor: "user",
            intent: "question",
          }),
          item("explanation", "note", "Investigator", "main", {
            actor: "investigator",
            detail: "See the record [passage].",
          }),
          item("proceed", "instruction", "Check departures", "main", {
            actor: "user",
            intent: "instruction",
          }),
          item("progress", "note", "Investigator", "main", {
            actor: "investigator",
            detail: "Checking the date of the departure.",
          }),
          ...["r1", "r2"].map((id) =>
            item(id, "execution", "Rejected record", "main", {
              actor: "reader",
              detail: "source (source): Quote this passage first.",
            }),
          ),
          item("end", "note", "Investigator", "main", {
            actor: "investigator",
            detail:
              "SkyWire [source]. Time will tell. Unknown [e999].\n\nSee SkyWire and New Bay.",
          }),
        ],
      },
    }),
  );
  await page.reload();
  await page.waitForSelector("#node-main");
  if (await page.isHidden("#notes")) await page.click("#notes-toggle");
  check(
    await page.isVisible(
      '[data-event="explanation"] .citation[data-node="passage"]',
    ),
    "Missing citation on saved answer",
  );
  check(
    await page.isHidden('[data-event="explanation"] .read-more'),
    "Short cited answer must not flicker between preview and full size",
  );
  const progress = page.locator('[data-event="progress"]');
  check(
    (await progress.locator("button").first().innerText()) ===
      "Checking the date of the departure." &&
      !(await progress.innerText()).includes("Investigator"),
    "Show the update once without the generic actor title",
  );
  const update = progress.locator("button").first();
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
      .locator('#node-r1, #node-r2, [data-event="r1"]:visible')
      .count()),
    "Rejections leaked into map or log",
  );
  await page
    .locator("#conversation summary", { hasText: "View errors" })
    .click();
  check(
    (await page.isVisible('[data-event="r1"]')) &&
      (await page.innerText('[data-event="r2"]')).includes("source (source)"),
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
    (await answer.locator('button[data-node="source"]').count()) === 1 &&
      (await answer.innerText()).includes("[e999]"),
    "Missing inline reference",
  );
  const matches = answer.locator('button[data-node="publisher"]');
  check(
    (await matches.count()) === 2 &&
      (await matches.last().getAttribute("aria-label")).endsWith("Airport"),
    "Ambiguous or repeated publisher match",
  );
  await matches.last().click();
  check(
    await page.evaluate(() => document.activeElement.textContent === "Airport"),
    "Wrong publisher",
  );
  await page.click("#dismiss");
  check(await page.isVisible("#report[open]"), "Citation closed report");
  await matches.first().click();
  check(
    await page.evaluate(
      () => document.activeElement.textContent === "Schedule",
    ),
    "Focused a snippet instead of the result",
  );
  check(
    await page.isVisible(
      '#inspector a[href="https://skywire.example/schedule"]',
    ),
    "Search match did not open",
  );
  if (problems.length) throw Error(problems.join(", "));
  if (errors.length) throw Error(errors.join("\n"));
  return "passed";
};
