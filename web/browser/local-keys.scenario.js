export default async function (page) {
  const localKeys = { openrouter: "missing", exa: "missing" };
  const pending = Promise.withResolvers();
  await page.route("**/api/config", async (route) => {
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
  await page.waitForSelector("#openrouter-key");
  const field = page.locator("#openrouter-key");
  if (
    (await field.getAttribute("type")) !== "password" ||
    !(await page.isVisible("#exa-key"))
  )
    throw Error("Missing masked setup");
  await field.fill("fictional");
  await page.click("#save-openrouter");
  await page.click("#replace-openrouter");
  await field.fill("draft");
  await page.fill("#exa-key", "fixture-search");
  await page.click("#save-exa");
  await page.waitForSelector("#replace-exa");
  if (!(await field.isVisible()) || (await field.inputValue()) !== "draft")
    throw Error("Another provider hid a pending edit");
  await field.fill("bad");
  await page.click("#save-openrouter");
  await page.getByText("Invalid fixture").waitFor();
  await page.click("#close-settings");
  await page.click("#funding-button");
  if ((await field.inputValue()) || (await field.isVisible()))
    throw Error("Stale password");
  await page.click("#replace-openrouter");
  await field.fill("slow");
  await page.click("#save-openrouter");
  await page.click("#close-settings");
  await page.click("#funding-button");
  const remove = page.locator("#forget-openrouter");
  const cancelled = await remove.isEnabled();
  pending.resolve();
  if (!cancelled) throw Error("Closing Settings left the request running");
  await page.click("#forget-openrouter");
  await field.waitFor();
  return "passed";
}
