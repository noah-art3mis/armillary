import type { Page } from "playwright-core";
import { setup, submit } from "./fixture.ts";

export default async function (page: Page) {
  const { check, finish } = await setup(page);
  await page.emulateMedia({ forcedColors: "active" });
  async function checkFocus(selector: string) {
    const field = page.locator(selector);
    await field.focus();
    const visible = await field.evaluate((el) => {
      const style = getComputedStyle(el);
      return (
        matchMedia("(forced-colors: active)").matches &&
        document.activeElement === el &&
        style.outlineStyle === "solid" &&
        parseFloat(style.outlineWidth) > 0 &&
        style.outlineColor !== "transparent" &&
        parseFloat(style.outlineOffset) < 0
      );
    });
    check(
      visible,
      selector + " needs a visible inset focus outline in forced colors",
    );
  }
  await checkFocus("#claim");
  await submit(page);
  await checkFocus("#message");
  await page.locator("#node-claim").press("Enter");
  await page.locator("#detail").waitFor();
  await page.keyboard.press("Escape");
  check(
    await page
      .locator("#node-claim")
      .evaluate((el) => el === document.activeElement),
    "Dismissing the inspector must return focus to the claim",
  );
  return finish();
}
