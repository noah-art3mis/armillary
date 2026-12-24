import { ids, claim, setup } from "./fixture.js";

export default async function (page) {
  const { finish } = await setup(page);
  await page.click("#more");
  if (
    await page
      .locator("#claim")
      .evaluate((el) => getComputedStyle(el).resize !== "none")
  )
    throw Error("Textarea resize");
  let release;
  const pending = new Promise((resolve) => (release = resolve));
  await page.route(
    "**/api/averitec",
    async (route) => {
      await pending;
      await route.fulfill({
        status: 503,
        json: { error: "Stale picker error" },
      });
    },
    { times: 1 },
  );
  await page.click("#advanced summary");
  await page.click("#browse-averitec");
  await page.waitForSelector("#benchmark-shuffle:disabled");
  await page.keyboard.press("Escape");
  await page.fill("#claim", claim);
  await page.click("#begin");
  await page.waitForSelector(`#node-${ids.photo}`);
  release();
  await page.waitForLoadState("networkidle");
  if (await page.isVisible("#error")) throw Error("Stale picker error");
  return finish();
}
