export default async function (page) {
  const localKeys = { openrouter: "missing", exa: "missing" };
  let failRefresh = false;
  await page.addInitScript(() => {
    const request = window.fetch;
    window.fetch = (url, options) => {
      if (String(url).endsWith("/api/keys")) window.keySignal = options.signal;
      return request(url, options);
    };
  });
  const pending = Promise.withResolvers();
  await page.route("**/api/config", async (route) => {
    if (failRefresh) return route.abort();
    const response = await route.fetch();
    const config = await response.json();
    await route.fulfill({ json: { ...config, cases: [], localKeys } });
  });
  await page.route("**/api/keys", async (route) => {
    const { provider, key } = route.request().postDataJSON();
    if (key === "slow") await pending.promise;
    if (key === "bad")
      return route.fulfill({ status: 400, json: { error: "Invalid fixture" } });
    localKeys[provider] = key ? "saved" : "missing";
    await route.fulfill({ status: 204 });
  });
  await page.reload();
  await page.waitForSelector("#begin");
  await page.waitForSelector("#local-openrouter-key");
  const field = page.locator("#local-openrouter-key");
  if (
    (await field.getAttribute("type")) !== "password" ||
    (await page.isVisible("#local-exa-key")) ||
    (await page.isVisible("#provider")) ||
    (await page.isVisible("#budget"))
  )
    throw Error("First launch should only ask for OpenRouter");
  if (
    !(await page.isVisible("#key-privacy")) ||
    !(await page.isVisible("#local-cost"))
  )
    throw Error("Missing privacy and cost before verification");
  await page.click("#key-privacy");
  if (
    !(await page.innerText("#privacy")).includes("unencrypted") ||
    (await page.innerText("#privacy")).includes("cookie")
  )
    throw Error("Incorrect local privacy");
  await page.click("#close-privacy");
  await page.click("#skip-key");
  if (
    !(await page.isVisible("#open-privacy")) ||
    !(await page.innerText("#allowance")).includes("hosted app")
  )
    throw Error("Missing local usage and privacy");
  await page.fill("#claim", "Airport fixture");
  await page.click("#begin");
  await field.waitFor();
  await field.fill("fictional");
  await page.click("#verify-openrouter");
  await page.waitForSelector("#local-exa-key, #replace-openrouter");
  if (!(await page.isVisible("#local-exa-key")))
    throw Error("Setup must continue with Exa");
  await page.waitForSelector("#exa-hint");
  await page
    .getByText("OpenRouter verified and connected", { exact: true })
    .waitFor();
  if (await field.isVisible()) throw Error("Showing two credential forms");
  await page.click("#skip-key");
  await page.click("#funding-button");
  await page.click("#remove-openrouter");
  await page.waitForSelector("#local-exa-key,#connect-openrouter");
  if (await page.isVisible("#local-exa-key"))
    throw Error("Removal resumed onboarding");
  await page.click("#close-settings");
  await page.click("#begin");
  await field.fill("fictional");
  await page.click("#verify-openrouter");
  await page.fill("#local-exa-key", "fixture-search");
  failRefresh = true;
  await page.click("#verify-exa");
  await page.waitForSelector("#replace-exa,#key-error:not(:empty)");
  failRefresh = false;
  if (!(await page.isVisible("#replace-exa"))) {
    throw Error("Successful verification lost after failed refresh");
  }
  const preview = page.locator("#budget-preview");
  if (!(await preview.isVisible())) throw Error("Missing budget preview");
  else {
    if (
      (await page.inputValue("#budget")) ||
      !(await preview.innerText()).includes("$1")
    )
      throw Error("Missing example for blank budget");
    await page.fill("#budget", "0.21");
    if (!(await preview.innerText()).includes("1,000,000"))
      throw Error("Budget preview ignores model price");
    await page.click("#provider");
    await page.getByRole("button", { name: "GPT-6 Luna" }).click();
    if (!(await preview.innerText()).includes("1,400,000"))
      throw Error("Preview ignored model change");
    await page.fill("#budget", "");
  }
  if (
    (await page
      .getByText("Verified and connected", { exact: true })
      .count()) !== 2
  )
    throw Error("Missing verification status");
  await page.click("#replace-openrouter");
  await field.fill("bad");
  await page.click("#verify-openrouter");
  await page.getByText("Invalid fixture").waitFor();
  await page.click("#key-back");
  if (await field.count()) throw Error("Stale password");
  await page.click("#replace-openrouter");
  await field.fill("slow");
  await page.click("#verify-openrouter");
  await page.click("#close-settings");
  await page.click("#funding-button");
  const remove = page.locator("#remove-openrouter");
  const cancelled =
    (await remove.isEnabled()) &&
    (await page.evaluate(() => window.keySignal.aborted));
  pending.resolve();
  if (!cancelled) throw Error("Closing Settings left the request running");
  await page.click("#remove-openrouter");
  await page.waitForSelector("#connect-openrouter");
  await page.click("#remove-exa");
  await page.waitForSelector("#connect-exa");
  if (
    !(await page
      .locator("#connect-exa")
      .evaluate((el) => el === document.activeElement))
  )
    throw Error("Removal left focus on another service");
  await page.click("#close-settings");

  // Begin also opens setup and must skip a key saved in another tab.
  localKeys.openrouter = "saved";
  await page.click("#begin");
  await page.waitForSelector("#local-openrouter-key, #local-exa-key");
  if (!(await page.isVisible("#local-exa-key")))
    throw Error("Begin prompted for a key saved in another tab");
  await page.click("#skip-key");
  // Another tab connected both services while Settings was closed.
  localKeys.openrouter = localKeys.exa = "saved";
  await page.click("#funding-button");
  await page.waitForSelector("#settings[open]");
  if (
    !(await page.isVisible("#replace-exa")) ||
    (await page.getAttribute("#begin", "data-available")) !== "true"
  )
    throw Error("Reopened Settings and Begin have stale key status");
  await page.click("#close-settings");

  if ((await page.inputValue("#claim")) !== "Airport fixture")
    throw Error("Lost claim");
  return "passed";
}
