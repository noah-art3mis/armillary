// Pass to playwright-cli run-code in a fresh browser on the local prototype.
async (page) => {
  const failures = [];
  const test = (condition, name) => {
    if (!condition) failures.push(name);
  };
  await page.reload();
  const prompt = page.locator("#prompt");
  const article = page.locator(".point").filter({ hasText: "Article" });
  const entry = page
    .locator(".entry")
    .filter({ has: page.getByRole("button", { name: "Article" }) })
    .first();
  test(!(await prompt.isVisible()), "no follow-up before selection");
  await entry.hover();
  test(
    await article.evaluate(
      (el) => getComputedStyle(el).outlineStyle !== "none",
    ),
    "preview sidebar node",
  );
  test(!(await prompt.isVisible()), "preview leaves form closed");
  await entry.getByRole("button").focus();
  await page.keyboard.press("Tab");
  test(
    await page.locator("#node-message").evaluate(
      (el) => getComputedStyle(el).outlineStyle !== "none",
    ),
    "keyboard preview overrides stationary pointer",
  );
  await entry.getByRole("button").click();
  test(
    (await article.getAttribute("aria-pressed")) === "true" &&
      (await prompt.isVisible()),
    "select sidebar node",
  );
  await prompt.fill("Article draft");
  await page.keyboard.press("Escape");
  test(!(await prompt.isVisible()), "dismiss follow-up");
  await article.click();
  test((await prompt.inputValue()) === "Article draft", "reopen node draft");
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
    if (!(await tab.isVisible("#prompt")))
      await tab.click(".point[aria-pressed=true]");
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
