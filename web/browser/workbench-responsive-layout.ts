import type { Page } from "playwright-core";
import { check } from "./page.ts";
export async function responsiveLayout(page: Page) {
  const sheet = page.locator("#notes");
  const search = sheet.getByRole("searchbox");
  for (const [width, height] of [
    [390, 844],
    [1024, 768],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    // Measure both rows in one layout after the summary resize has settled.
    await page
      .waitForFunction(() => {
        const summary = document.querySelector("#case-summary")!;
        const claimHeight = document
          .querySelector<HTMLElement>("#example")!
          .style.getPropertyValue("--claim-height");
        return (
          parseFloat(claimHeight) === summary.getBoundingClientRect().height &&
          Math.round(
            document.querySelector(".map")!.getBoundingClientRect().bottom,
          ) <= innerHeight
        );
      })
      .catch(() => {
        throw Error("Resize failure at " + width);
      });
    check(
      await page
        .locator(".graph-controls button")
        .evaluateAll((buttons) =>
          buttons.every(
            (button) =>
              getComputedStyle(button).backgroundColor !== "rgba(0, 0, 0, 0)",
          ),
        ),
      "Transparent graph control",
    );
    const { map, mini } = await page
      .locator("#example .left")
      .evaluate((left) => ({
        map: left.querySelector(".map")!.getBoundingClientRect().toJSON(),
        mini: left
          .querySelector(".minimap-slot")!
          .getBoundingClientRect()
          .toJSON(),
      }));
    check(
      mini && mini.x < mini.width && mini.y > height / 2,
      "Map controls should be bottom left at " + width,
    );
    const minimap = (await page.locator("#minimap").boundingBox())!;
    check(
      map.bottom >= mini.bottom,
      "Graph must fill the space behind the minimap",
    );
    for (const id of ["center-map", "zoom-out", "zoom-in"]) {
      const control = (await page.locator("#" + id).boundingBox())!;
      check(
        control.y + control.height <= minimap.y,
        id + " belongs above the minimap",
      );
    }
    const summary = page.locator("#case-summary");
    check(await summary.isVisible(), "Missing case summary");
    const verdict = (await summary.locator("#status strong").boundingBox())!;
    const cost = (await page.locator("#spent").boundingBox())!;
    const menu = (await page.locator("#more").boundingBox())!;
    check(
      cost.x + cost.width <= menu.x &&
        cost.y < menu.y + menu.height &&
        cost.x > width / 2,
      "Cost should sit beside menu",
    );
    const buttons = await page
      .locator("#example .graph-controls button:visible")
      .evaluateAll((items) => items.map((b) => b.id || b.dataset.layout));
    check(
      buttons[0] === "Pyramid" &&
        buttons[1] === "Constellation" &&
        buttons.at(-1) === "notes-toggle",
      "Layout pair first and log last",
    );
    if (width === 1440) {
      const tools = (await page.locator("#open-investigation").boundingBox())!;
      check(
        !(await page.isVisible("#library")) && !(await page.isVisible("#play")),
        "Redundant header actions",
      );
      const logo = (await page.locator("header h1").boundingBox())!;

      const log = (await sheet.boundingBox())!;
      await page.click("#more");
      const dropdown = (await page.locator("#menu").boundingBox())!;
      check(
        Math.abs(dropdown.x + dropdown.width - menu.x - menu.width) < 1,
        "Align dropdown with its trigger beside the log",
      );
      await page.keyboard.press("Escape");
      check(
        log.y < logo.y + logo.height &&
          (await page.locator("#more").boundingBox())!.x < log.x,
        "Log should extend beside navbar",
      );
      const last = (await page.locator("#notes-toggle").boundingBox())!;
      check(last.x + last.width <= log.x, "Log and graph controls overlap");
      check(
        verdict.y < tools.y + tools.height && log.y < tools.y + tools.height,
        "Verdict and log leave unused space beside controls",
      );
    }
    const claim = await summary.locator("#case-title").boundingBox();
    const action = summary.locator("#open-report.primary");
    const rect = await action.boundingBox();
    check(
      verdict &&
        claim &&
        rect &&
        verdict.x === claim.x &&
        verdict.x < width / 4 &&
        rect.x < width / 2 &&
        rect.y >= claim.y + claim.height &&
        verdict.y >= (await page.locator("header").boundingBox())!.height,
      "Verdict, claim and report should sit at top left at " + width,
    );
    if (await page.isHidden("#notes"))
      await page.locator("#notes-toggle").press("Enter");
    check(
      (await sheet.locator(".case-search svg").isVisible()) &&
        (await search.boundingBox())!.width >
          (await sheet.boundingBox())!.width / 2,
      "Use the space for search",
    );
    const draft = page.locator("#message");
    const draftHeight = () => draft.evaluate((input) => input.clientHeight);
    const single = await draftHeight();
    await draft.fill(
      "Check the flight log and compare it with the airport notice to see when cargo flights resumed.",
    );
    check((await draftHeight()) > single, "Wrapped draft did not grow");
    await draft.fill("Check");
    check((await draftHeight()) === single, "Short draft did not shrink");
    await draft.press("Shift+Enter");
    check((await draftHeight()) > single, "New line did not grow");
    await draft.fill("");
    check((await draftHeight()) === single, "Empty draft did not shrink");
    check(
      await page
        .locator("#conversation")
        .evaluate((log) => log.scrollWidth === log.clientWidth),
      "Log scrolls sideways",
    );
    await page.emulateMedia({ reducedMotion: "no-preference" });
    for (const value of ["First line\nSecond line", ""]) {
      const moved = await draft.evaluate(
        async (input: HTMLTextAreaElement, text) => {
          const start = input.clientHeight;
          input.value = text;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          const animations = input.getAnimations();
          await Promise.all(animations.map((animation) => animation.finished));
          return (
            animations.length > 0 &&
            (text ? input.clientHeight > start : input.clientHeight < start)
          );
        },
        value,
      );
      check(
        moved,
        value ? "Draft did not animate open" : "Draft did not animate closed",
      );
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    const full = await page
      .locator("#conversation .report-link")
      .first()
      .evaluate((button: HTMLElement) => {
        const entry = button.parentElement!;
        const css = getComputedStyle(entry);
        return (
          getComputedStyle(button).fontFamily.includes("Fraunces") &&
          button.offsetWidth ===
            entry.clientWidth -
              parseFloat(css.paddingLeft) -
              parseFloat(css.paddingRight)
        );
      });
    check(full, "Log report action should fill its line at " + width);
    check(
      await page.evaluate(
        () => document.scrollingElement!.scrollHeight <= innerHeight,
      ),
      "Opening the investigation sheet should not scroll the page at " + width,
    );
    if (width < 960) await page.locator("#notes-close").press("Enter");
    if (width < 960)
      check(
        await page.isVisible("#case-summary #open-report"),
        "Report unavailable with panel closed",
      );
  }
}
