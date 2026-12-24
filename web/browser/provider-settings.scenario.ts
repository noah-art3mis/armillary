import type { Page } from "playwright-core";
import { chooseModel, claim, setup } from "./fixture.ts";

export default async function (page: Page) {
  const { check, finish, requests } = await setup(page);
  check(
    (await page
      .locator("#search-provider")
      .evaluate((el: HTMLButtonElement) => el.value)) === "exa",
    "Missing Exa search",
  );
  await chooseModel(page, check, "openrouter");
  if (await page.isVisible("#settings"))
    throw Error("Available provider interrupted selection");
  await chooseModel(page, check, "unconfigured");
  if (
    !(await page.isVisible("#settings")) ||
    (await page.innerText("#access")) !== "Missing provider key."
  )
    throw Error("Missing setup on unavailable provider selection");
  await page.keyboard.press("Escape");
  await page.fill("#claim", claim);
  if ((await page.innerText("#begin")) !== "Submit")
    throw Error("Submit was replaced for unavailable provider");
  await page.click("#begin");
  if (
    !(await page.isVisible("#settings")) ||
    requests.length ||
    (await page.inputValue("#claim")) !== claim
  )
    throw Error("Unavailable submission lost draft or sent data");
  await page.keyboard.press("Escape");
  await page.fill("#claim", "");
  await chooseModel(page, check, "openrouter");
  if ((await page.innerText("#begin")) !== "Submit")
    throw Error("Submit missing for available provider");
  await page.click("#more");
  await page.click("#settings-toggle");
  if (await page.innerText("#access"))
    throw Error("Settings show stale requirements");
  await page.click("#close-settings");
  return finish();
}
