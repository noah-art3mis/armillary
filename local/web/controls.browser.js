// Start in the airport case. Check real computed dimensions in both themes.
async (page) => {
  const url = page.url().split("#")[0];
  await page.goto(url);
  await page.waitForSelector("#home");
  if (await page.locator("#saved").isVisible())
    throw Error("Saved cases still inline");
  await page.click("#library");
  await page.locator("#saved[open] #cases a").first().waitFor();
  await page.keyboard.press("Escape");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const heights = await page
      .locator("#context-toggle,#attach,#budget,#provider,#begin")
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    if (heights.length !== 5 || heights.some((h) => h !== 43))
      throw Error("Unequal control heights " + heights);
    if (
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      )
    )
      throw Error("Horizontal overflow");
  }
  await page.click("#library");
  await page.locator("#cases a").first().click();
  await page.waitForSelector("#node-claim");
  await page.click("#open-report");
  const chip = page.locator("#report .citation").first();
  if ((await chip.boundingBox())?.height !== 18)
    throw Error("Oversized citation");
  await chip.focus();
  await page.locator("#citation-preview").waitFor();
  await chip.press("Enter");
  await page.locator("#detail-title").waitFor();
  await page.click("#dismiss");
  await page.click("#more");
  await page.click("#show-tokens");
  await page.locator("#tokens").waitFor();
  if (
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  )
    throw Error("Tokens overflow");
  await page.click("#tokens-back");
  await page.locator("#node-claim").waitFor();
  return "Controls passed";
};
