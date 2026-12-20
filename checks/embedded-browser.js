async (page) => {
  const iframe = page.frameLocator("iframe");
  const claim = iframe.locator("#node-claim");
  await claim.waitFor();
  if (!(await claim.innerText()).includes("North Bay Airport"))
    throw Error("Wrong claim");
  for (const step of [
    "record claim",
    "open thread",
    "scope",
    "search",
    "citation",
    "passage",
  ])
    await page.locator("#continue").click();
  await iframe.locator(".point[data-kind=Evidence]").waitFor();
  await page.locator("#finish").click();
  await iframe.locator("#report[open]").waitFor();
  if (!(await iframe.locator("#report").innerText()).includes("cargo"))
    throw Error("Missing report");
  await iframe.locator("#verification [data-node^=citation]").first().click();
  await iframe.locator("#inspector a").first().click();
  await page.waitForFunction(() =>
    document.body.dataset.link?.includes("example.org/airport/flight-log"),
  );
  await page.evaluate(() => {
    document.body.dataset.deny = "true";
  });
  await iframe.locator("#inspector a").first().click();
  await iframe.getByText(/Copy the source link/).waitFor({ state: "attached" });
  await page.reload();
  await iframe.locator("#open-report").waitFor();
  if (await iframe.locator("#report[open]").count())
    throw Error("Reopened a finished report automatically");
  await iframe.locator("#open-report").click();
  await iframe.locator("#dismiss-report").click();
  return "passed";
}
