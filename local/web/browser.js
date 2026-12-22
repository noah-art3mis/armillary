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
    provider: "airport",
    title: claim,
    status: "done",
    cost: 0,
    revision: 1,
    events: [
      item("main", "claim", claim),
      item("cargo", "question", "Did cargo flights depart?", "main", {
        detail:
          "The claim concerns all flights. One departure would disprove it.",
      }),
      item("lookup", "search", "Look up 12 May departures", "cargo", {
        query: "North Bay departures",
        results: [
          {
            title: "Departures by flight",
            url: "https://example.org/list",
            text: "Departure table",
          },
        ],
        cases: ["prior"],
      }),
      item("source", "source", "Airport departure log", "lookup", {
        detail: "Before Cargo flight NB24 departed at noon on 12 May. After",
        url: "https://example.org/airport/flight-log",
        quote: "Cargo flight NB24 departed at noon on 12 May.",
        locator: "12 May",
      }),
      item("passage", "passage", "Noon departure", "source", {
        quote: "Cargo flight NB24 departed at noon on 12 May.",
      }),
      item("fact", "finding", "A cargo flight took off at noon", "source", {
        relation: "contradicts",
        stance: "Unsupported",
        detail: "The departure rules out a closure to all flights.",
      }),
      item("dispatch", "lead", "Check the dispatch log", "cargo", {
        status: "open",
      }),
      item("photo", "source", "Notice image", "main", {
        mime: "image/png",
        original: "/api/cases/abc/original/e1",
        regions: [{ location: "Top" }, { location: "Bottom" }],
      }),
      item("report", "report", "Refuted", "main", {
        detail:
          "North Bay Airport remained open to cargo flights on 12 May. The flight log does not establish whether passenger flights operated.",
        links: ["source", "fact"],
      }),
    ],
  };
  const requests = [];
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    if (req.method() === "POST") requests.push(req.postDataJSON());
    await route.fulfill({
      json: req.url().endsWith("/config")
        ? {
            providers: [
              { id: "openrouter", label: "OpenRouter", available: true },
              { id: "chatgpt", label: "ChatGPT", available: true },
              { id: "airport", available: true, label: "Airport" },
            ],
            cases: [
              {
                id: "old",
                title: "Old case",
                status: "done",
                updatedAt: data.events[0].at,
              },
            ],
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
  await page.locator("#provider").selectOption("chatgpt");
  await page.evaluate(() => (window.confirm = () => true));
  await Promise.all([
    page.locator("#cases button").click(),
    page.waitForResponse((r) => r.url().endsWith("/config")),
  ]);
  await page.locator("#airport").waitFor();
  check(
    (await page.locator("#provider").inputValue()) === "chatgpt",
    "Deleted case reset provider",
  );
  await page.locator("#provider").selectOption("openrouter");
  await page.locator("#airport").click();
  await page.locator("#node-photo").press("Enter");
  const regions = page.locator("#inspector").getByText("Correct this reading");
  await regions.first().click();
  await page.locator("#message").fill("Keep my draft");
  await page.evaluate(() => (window.confirm = () => false));
  await regions.last().click();
  check(
    (await page.locator("#message").inputValue()) === "Keep my draft",
    "Draft overwritten",
  );
  await page.locator("#message").fill("");
  await page.locator("#dismiss").click();
  await page.locator("#intent").selectOption("instruct");
  await page.locator("#node-cargo").click();
  await page.locator("#expand").click();
  await page.locator("#node-lookup").waitFor();
  await page.locator("#dismiss").click();
  await page.locator("#node-lookup").click();
  check(
    await page.locator('#inspector a[href="https://example.org/list"]').count(),
    "Missing search links",
  );
  check(
    await page.locator('#inspector a[href="#case=prior"]').count(),
    "Missing prior case links",
  );
  await page.locator("#dismiss").click();
  await page.locator("#node-passage").click();
  check(
    await page.locator("#inspector mark").count(),
    "Missing evidence highlight",
  );
  await page.locator("#dismiss").click();
  await page.locator("#node-source").click();
  await page.locator("#message").fill("Check the dispatch log");
  await page.locator("#dismiss").click();
  await page.locator("#node-fact").click();
  check(
    (await page.locator("#inspector").innerText()).includes("contradicts"),
    "Finding lacks relationship",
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
  await page.locator("#node-source").click();
  await page.getByRole("link", { name: "Open publisher" }).waitFor();
  await page.locator("#dismiss").click();
  await page.locator("#notes-close").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("#node-cargo").press("Enter");
  await page.locator("#inspector").getByText("Reply", { exact: true }).click();
  await page.locator("#clear").click();
  await page.locator("#notes-close").click();
  await page.locator("#node-source").press("Enter");
  await page
    .locator("#inspector")
    .getByText("Correct", { exact: true })
    .click();
  await page.locator("#intent").selectOption("correct");
  await page.locator("#message").fill("Check the date");
  await Promise.all([
    page.locator("#send").click(),
    page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/cases/north") && r.request().method() === "POST",
    ),
  ]);
  if (requests[2]?.target !== "source" || requests[2].action !== "correct")
    throw Error("Correction lost its target");
  await page.locator("#back").click();
  await page.locator("#claim").fill(claim);
  await page.locator("#files").setInputFiles({
    name: "note.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("abc"),
  });
  await page.locator("#budget").fill("0.5");

  Object.assign(data, {
    provider: "openrouter",
    status: "failed",
    budget: 0.5,
    uncertain: true,
  });
  await page.evaluate(() => {
    const read = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (file) {
      window.finishRead = () => read.call(this, file);
    };
  });
  await page.locator("#begin").click();
  await page.locator("#provider").selectOption("chatgpt");
  check(
    await page.locator("#begin").isDisabled(),
    "Provider change enabled duplicate submission",
  );
  await page.locator("#budget").fill("2");
  await page.locator("#claim").fill("Next claim");
  await page.evaluate(() => window.finishRead());

  await page.locator("#node-main").waitFor();
  if (
    requests[3].provider !== "openrouter" ||
    requests[3].budget !== 0.5 ||
    requests[3].files[0].data !== "YWJj"
  )
    problems.push("Submission lost file or budget");
  await page.locator("#zoom-in").click();
  if (await page.evaluate(() => "held" in window))
    throw Error("Zoom wrote camera state to window");
  await page.locator("#back").click();
  await page.locator("#claim").waitFor();
  check(
    (await page.locator("#claim").inputValue()) === "Next claim",
    "Cleared new draft",
  );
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
    await page.locator("#play").click();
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
      close() {}
    };
  });
  Object.assign(data, { status: "running", start: "ticket?", revision: 2 });
  await page.locator("#back").click();
  await page.locator("#airport").click();
  await page.locator("#node-main").waitFor();
  check(
    (await page.evaluate(() => window.streamUrl)) ===
      "/api/cases/north/events?start=ticket%3F",
    "Missing start ticket",
  );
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
    (await page.locator("#status").innerText()).includes("done"),
    "Stale POST rolled back terminal snapshot",
  );
  if (problems.length) throw Error(problems.join(", "));
  if (errors.length) throw Error(errors.join("\n"));
  return "passed";
};
