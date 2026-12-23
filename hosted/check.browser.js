// Run in a fresh browser against the isolated hosted preview.
async (page) => {
  const check = (ok, message) => {
    if (!ok) throw Error(message);
  };
  await page.goto(new URL("/", page.url()).href);
  await page.waitForSelector("#begin");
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
  await page.click("#privacy summary");
  check(
    (await page.innerText("#privacy")).includes("IP address"),
    "Missing data disclosure",
  );
  await page.click("#privacy summary");
  await page.click("#provider");
  check(
    (await page.locator("#models tbody tr").count()) === 1,
    "Unfunded premium models shown",
  );
  await page.keyboard.press("Escape");
  await page.click("#funding-button");
  await page.fill("#exa-key", "placeholder-exa");
  await page.click("#save-exa");
  await page.waitForSelector("#forget-exa");
  await page.reload();
  await page.waitForSelector("#funding-button");
  check(
    (await page.innerText("#funding-button")).includes("Exa · My credits"),
    "Lost personal search funding",
  );
  await page.click("#funding-button");
  check(
    !(await page.inputValue("#exa-key")),
    "Credential returned to the browser",
  );
  await page.keyboard.press("Escape");
  let submitted;
  await page.route(
    "**/api/cases",
    async (route) => {
      submitted = route.request().postDataJSON().funding;
      await route.fulfill({ status: 400, json: { error: "Fixture" } });
    },
    { times: 1 },
  );
  await page.fill("#claim", "North Bay Airport closed.");
  await page.click("#begin");
  await page.locator("#error").waitFor();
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
  await page.click("#airport");
  await page.waitForSelector("#status strong");
  check(
    (await page.innerText("#status")) === "Refuted",
    "Airport fixture failed",
  );
  await page.click("#more");
  check(
    (await page.innerText("#copy-link")).includes("private case link"),
    "Wrong hosted case link label",
  );
  check(
    (await page.innerText("#feedback")).includes("GitHub") &&
      (await page.getAttribute("#feedback", "href")) ===
        "https://github.com/noah-art3mis/armillary/issues/new",
    "Feedback must open a blank public issue",
  );
  await page.click("#settings-toggle");
  await page.waitForSelector("#settings[open]");
  check(!(await page.isVisible("#account-email")), "Unexpected email input");
  await page.keyboard.press("Escape");
  await page.click("#library");
  await page.waitForSelector("#guest-history");
  const download = page.waitForEvent("download");
  await page.click("#export-all");
  const result = await download;
  check(
    result.suggestedFilename() === "armillary.zip" && !(await result.failure()),
    "Download failed",
  );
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
  await page.click("#try-airport");
  await page.waitForSelector("#status strong");
  await page.unroute("**/api/config");
  return "Hosted passed";
};
