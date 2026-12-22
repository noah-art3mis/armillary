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
    events: [
      item("main", "claim", claim),
      item("cargo", "question", "Did cargo flights depart?", "main", {
        detail:
          "The claim concerns all flights. One departure would disprove it.",
      }),
      item("lookup", "search", "Look up 12 May departures", "cargo", {
        query: "North Bay departures",
      }),
      item("source", "source", "Airport departure log", "lookup", {
        url: "https://example.org/airport/flight-log",
        quote: "Cargo flight NB24 departed at noon on 12 May.",
        locator: "12 May",
      }),
      item("fact", "finding", "A cargo flight took off at noon", "source", {
        detail: "The departure rules out a closure to all flights.",
      }),
      item("dispatch", "lead", "Check the dispatch log", "cargo", {
        status: "open",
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
              { id: "airport", available: true, label: "Airport" },
            ],
            cases: [],
          }
        : data,
    });
  });
  await page.goto(page.url().split("#")[0]);
  await page.locator("#airport").click();
  await page.locator("#node-cargo").click();
  await page.locator("#expand").click();
  await page.locator("#node-lookup").waitFor();
  await page.locator("#node-source").click();
  await page.locator("#message").fill("Check the dispatch log");
  await page.locator("#node-fact").click();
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
  await page.locator("#close-detail").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("#node-cargo").press("Enter");
  await page.locator("#clear").click();
  await page.locator("#node-source").press("Enter");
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
  await page
    .locator("#files")
    .setInputFiles({
      name: "note.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("abc"),
    });
  await page.locator("#budget").fill("0.5");
  await page.locator("#begin").click();
  await page.locator("#node-main").waitFor();
  if (
    requests[3].provider !== "openrouter" ||
    requests[3].budget !== 0.5 ||
    requests[3].files[0].data !== "YWJj"
  )
    throw Error("Submission lost file or budget");
  await page.locator("#zoom-in").click();
  if (await page.evaluate(() => "held" in window))
    throw Error("Zoom wrote camera state to window");
  if (errors.length) throw Error(errors.join("\n"));
  return "passed";
};
