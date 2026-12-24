import type { Page } from "playwright-core";
export default async function (page: Page) {
  const localKeys = { openrouter: "missing", exa: "missing" };
  let failRefresh = false;
  await page.addInitScript(() => {
    const request = window.fetch;
    window.fetch = (url, options) => {
      if (String(url).endsWith("/api/keys")) window.keySignal = options?.signal;
      return request(url, options);
    };
  });
  const pending = Promise.withResolvers<void>();
  await page.route("**/api/config", async (route) => {
    if (failRefresh) return route.abort();
    const response = await route.fetch();
    const config = await response.json();
    await route.fulfill({ json: { ...config, cases: [], localKeys } });
  });
  await page.route("**/api/keys", async (route) => {
    const {
      provider,
      key,
    }: { provider: keyof typeof localKeys; key?: string } = route
      .request()
      .postDataJSON();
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
  if (
    (await page.inputValue("#budget")) ||
    !(await page.isVisible("#budget-help"))
  )
    throw Error("Expected an optional budget with spending guidance");
  for (const amount of ["", "0.21"]) {
    await page.fill("#budget", amount);
    if ((await page.innerText("#settings-fields")).includes("tokens"))
      throw Error("Unexpected token estimate in Settings");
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
    (await page.evaluate(() => window.keySignal?.aborted));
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
  // Refreshing missing connections must not include edits made after Submit.
  localKeys.exa = "missing";
  await page.click("#funding-button");
  await page.waitForSelector("#connect-exa");
  await page.click("#close-settings");
  localKeys.exa = "saved";
  const refresh = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  await page.route("**/api/config", async (route) => {
    started.resolve();
    await refresh.promise;
    await route.fallback();
  });
  const submitted = Promise.withResolvers<{ text?: string }>();
  await page.route("**/api/cases", async (route) => {
    submitted.resolve(route.request().postDataJSON());
    await route.fulfill({ status: 400, json: { error: "Fixture stopped" } });
  });
  await page.click("#begin");
  await started.promise;
  await page.fill("#claim", "Private follow-up draft");
  refresh.resolve();
  if ((await submitted.promise).text !== "Airport fixture")
    throw Error("Configuration refresh submitted a later edit");
  return "passed";
}
