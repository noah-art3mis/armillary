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
  check(await page.isVisible("#account-action"), "Missing sign in button");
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
  await page.click("#settings-toggle");
  await page.waitForSelector("#settings[open]");
  check(await page.isVisible("#account-email"), "Missing optional sign-in");
  await page.keyboard.press("Escape");
  return "Hosted passed";
};
