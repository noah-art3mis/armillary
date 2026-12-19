// Pass to playwright-cli run-code in a fresh browser on the local prototype.
async (page) => {
  const failures = [];
  const test = (condition, name) => {
    if (!condition) failures.push(name);
  };
  await page.reload();
  const chip = page.locator("#conversation button").first();
  await chip.focus();
  await page.keyboard.press("Enter");
  test(
    await chip.evaluate((b) => b === document.activeElement),
    "margin chip focus",
  );
  await page.click("#verification button");
  const link = page.locator("#inspector a");
  await link.focus();
  await page.keyboard.press("Enter");
  await page.locator("dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({ state: "detached" });
  test(
    await link.evaluate((a) => a === document.activeElement),
    "source focus",
  );
  const submit = async (tab, text) => {
    await tab.fill("#prompt", text);
    await tab.press("#prompt", "Enter");
  };
  const unique = Date.now();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error("Quota");
    };
  });
  await submit(page, "retry " + unique);
  test(
    (await page.inputValue("#prompt")) === "retry " + unique,
    "preserve failed draft",
  );
  test(
    (await page.locator("#storage").innerText()) ===
      "Couldn’t save your instruction. Try again before leaving.",
    "explain failure",
  );
  await page.reload();
  const other = await page.context().newPage();
  try {
    await other.goto(page.url());
    await submit(page, "A " + unique);
    await submit(other, "B " + unique);
    await page.reload();
    const history = await page.innerText("#conversation");
    for (const tab of ["A", "B"])
      test(history.includes(tab + " " + unique), "stored note from " + tab);
  } finally {
    await other.close();
  }
  if (failures.length) throw Error(failures.join(", "));
  return "Browser checks passed";
}
