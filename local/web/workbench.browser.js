// Run against a populated local airport case in a disposable browser.
async (page) => {
  const check = (ok, message) => {
    if (!ok) throw Error(message);
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.locator("#node-claim").waitFor();
  check(
    (await page.locator("[data-layout]").count()) === 3,
    "Missing Armillary layouts",
  );
  for (const view of ["Radial", "Constellation", "Pyramid"]) {
    await page.click('[data-layout="' + view + '"]');
    check((await page.getAttribute(".map", "data-view")) === view, view);
  }
  await page.click("#more");
  await page.click("#appearance summary");
  await page.selectOption("#theme", "Antares");
  await page.selectOption("#logo", "Original");
  await page.keyboard.press("Escape");
  await page.click("#nodes-toggle");
  await page.click("#open-leads");
  await page
    .getByRole("button", { name: "Check the passenger schedule", exact: true })
    .first()
    .click();
  await page.locator("#detail-title").waitFor();
  await page.click("#connections");
  await page.locator("#relations[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.click("#dismiss");
  await page.click("#nodes-close");
  await page.click("#trace");
  check((await page.locator(".lit").count()) > 0, "Trace evidence");
  await page.click("#open-report");
  await page.locator("#report[open] .chip").first().click();
  await page.locator("#detail-title").waitFor();
  await page.click("#dismiss");
  await page.click("#play");
  check(await page.isHidden("#compose"), "Replay must be read-only");
  await page.click("#end");
  check(await page.isVisible("#compose"), "End replay");
  await page.click("#more");
  await page.click(".method-link");
  await page.locator("#methodology").waitFor();
  await page.click("#methodology > a");
  await page.locator("#node-claim").waitFor();
  return "Workbench passed";
};
