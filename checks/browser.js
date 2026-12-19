// Pass to playwright-cli run-code in a fresh browser on the local prototype.
async (page) => {
  const failures = [];
  const test = (condition, name) => {
    if (!condition) failures.push(name);
  };
  await page.reload();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const fadesOnly = () =>
    page.evaluate(() =>
      document
        .getAnimations()
        .every((animation) =>
          animation.effect
            .getKeyframes()
            .every(
              (frame) =>
                !(
                  "scale" in frame ||
                  "transform" in frame ||
                  "strokeDashoffset" in frame
                ),
            ),
        ),
    );
  await page.click("#replay");
  test(await fadesOnly(), "static replay positions");
  await page.click("#skip");
  test(await fadesOnly(), "static report");
  await page.reload();
  const prompt = page.locator("#prompt");
  const article = page.locator(".point").filter({ hasText: "Article" });
  const entry = page
    .locator(".entry")
    .filter({ has: page.getByRole("button", { name: "Article" }) })
    .first();
  test(!(await prompt.isVisible()), "no follow-up before selection");
  test(
    await page
      .locator(".point")
      .evaluateAll((nodes) =>
        nodes.every(
          (el) => el.querySelector(".metadata").textContent === el.dataset.kind,
        ),
      ),
    "card headings only show node type",
  );
  await article.scrollIntoViewIfNeeded();
  const card = await article.boundingBox();
  await page.mouse.move(card.x + card.width / 2, card.y + card.height / 2);
  await page.mouse.down();
  await page.mouse.move(card.x, card.y + card.height);
  await page.mouse.up();
  test(!(await prompt.isVisible()), "drag does not select");
  await page.reload();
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
    await page
      .locator("#node-message")
      .evaluate((el) => getComputedStyle(el).outlineStyle !== "none"),
    "keyboard preview overrides stationary pointer",
  );
  const box = await entry.boundingBox();
  await page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height / 2);
  test(
    await article.evaluate((el) => el.classList.contains("preview")),
    "resume pointer preview within same note",
  );
  await entry.getByRole("button").click();
  test(
    (await article.getAttribute("aria-pressed")) === "true" &&
      (await prompt.isVisible()),
    "select sidebar node",
  );
  test(
    await article.evaluate(
      (el) =>
        el.getBoundingClientRect().top >= 0 &&
        el.getBoundingClientRect().bottom <= innerHeight,
    ),
    "selected sidebar node in view",
  );
  test(
    await page.locator("#inspector").evaluate((el) => {
      const map = document.querySelector(".map").getBoundingClientRect(),
        box = el.getBoundingClientRect();
      return box.top >= map.top && box.bottom <= map.bottom;
    }),
    "floating detail over graph",
  );
  await page.locator(".map").click({ position: { x: 3, y: 3 } });
  test(!(await prompt.isVisible()), "canvas dismisses detail");
  await entry.getByRole("button").click();
  for (const id of ["archive", "post"]) {
    const node = page.locator("#node-" + id);
    await node.focus();
    test(
      await node.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
        );
      }),
      "focused node visible over popover " + id,
    );
  }
  await prompt.fill("Article draft");
  await page.getByRole("link", { name: "Methodology" }).click();
  await page.locator("#methodology h1").waitFor();
  test(
    (await page.locator("#methodology h1").isVisible()) &&
      !(await article.isVisible()),
    "methodology page",
  );
  await page.getByRole("link", { name: "Back to investigation" }).click();
  await prompt.waitFor();
  test(
    (await prompt.isVisible()) &&
      (await prompt.inputValue()) === "Article draft",
    "return to pinned draft",
  );
  await page.click("#open-report");
  await page.goBack();
  await page.locator("#methodology h1").waitFor();
  test(
    (await page.locator(":modal").count()) === 0,
    "history navigation closes report",
  );
  await page.getByRole("link", { name: "Back to investigation" }).click();
  await prompt.waitFor();
  for (const name of ["Constellation", "Radial", "Pyramid"]) {
    const view = page.getByRole("button", { name, exact: true });
    await view.click();
    if (name === "Constellation") {
      await article.hover();
      test(
        await article.locator(".summary").isVisible(),
        "circle shows its passage on hover",
      );
    }
    test(
      (await view.getAttribute("aria-pressed")) === "true" &&
        (await article.getAttribute("aria-pressed")) === "true" &&
        (await prompt.inputValue()) === "Article draft",
      "preserve selection and draft in " + name,
    );
  }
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
  test(
    !(await page.locator("#report").isVisible()),
    "full report initially closed",
  );
  await page.click("#open-report");
  test(
    await page.locator("#report:modal").isVisible(),
    "report opens as modal",
  );
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    }),
  );
  await page.click("#copy-report");
  test(
    await page.evaluate(
      () =>
        window.copied.includes("Unconfirmed") &&
        window.copied.includes("08:12") &&
        !window.copied.includes("Copy report"),
    ),
    "copy the report without controls",
  );
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw Error("denied");
    };
  });
  await page.click("#copy-report");
  test(
    (await page.innerText("#copy-status")).includes("Couldn’t"),
    "copy failure",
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
