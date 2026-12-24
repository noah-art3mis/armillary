import type { Page } from "playwright-core";
import { casePath, ids, priorCaseId, setup, submit } from "./fixture.ts";

export default async function (page: Page) {
  const { check, data, finish, requests } = await setup(page);
  await submit(page);
  const example = page.getByRole("button", {
    name: "Use as example",
    exact: true,
  });
  await page.locator(`#node-${ids.photo}`).press("Enter");
  const regions = page.locator("#inspector").getByText("Correct this reading");
  await regions.first().click();
  await page.locator("#message").fill("Keep my draft");
  await page.evaluate(() => (window.confirm = () => false));
  await page.click("#more");
  await page.click("#advanced summary");
  await page.click("#browse-averitec");
  await example.first().click();
  await page.keyboard.press("Escape");
  if ((await page.inputValue("#message")) !== "Keep my draft")
    throw Error("Picker lost message");
  await regions.last().click();
  check(
    (await page.locator("#message").inputValue()) === "Keep my draft",
    "Draft overwritten",
  );
  await page.locator("#message").fill("");
  await page.locator("#dismiss").click();
  if (await page.locator("#intent").count())
    throw Error("Manual classification");
  const toggle = page.locator("#branches-toggle");
  check(
    (await toggle.innerText()).trim() === "Expand all",
    "Missing expand text",
  );
  if (!(await toggle.isVisible())) throw Error("Missing global toggle");
  await toggle.click();
  check(
    (await page.isVisible(`#node-${ids.lookup}`)) &&
      (await toggle.innerText()).trim() === "Collapse all" &&
      (await toggle.getAttribute("aria-label")) === "Collapse all branches",
    "Global expansion failed",
  );
  await toggle.click();
  check(
    !(await page.isVisible(`#node-${ids.lookup}`)) &&
      (await toggle.getAttribute("aria-label")) === "Expand all branches",
    "Global collapse failed",
  );
  await page.locator(`#node-${ids.cargo}`).press("Enter");
  check(!(await page.locator("#expand").count()), "Unexpected branch action");
  await toggle.click();
  await page.locator(`#node-${ids.lookup}`).waitFor();
  if (!(await page.isVisible("#branches-toggle")))
    throw Error("Missing collapse all");
  await page.locator(`#node-${ids.lookup}`).press("Enter");
  await page.click("#branches-toggle");
  check(
    !(await page.isVisible(`#node-${ids.lookup}`)) &&
      (await page.isEnabled("#branches-toggle")) &&
      (await page.innerText("#detail-title")) === "Did cargo flights depart?",
    "Collapse all lost the active question",
  );
  await toggle.click();
  await page.locator(`#node-${ids.lookup}`).waitFor();
  await page.locator("#dismiss").click();
  await page.locator(`#node-${ids.lookup}`).press("Enter");
  check(
    (await page.innerText("#inspector > small:first-child")) ===
      "#03 · Search · $0.007",
    "Expected numbered search and cost without the internal actor",
  );
  check(
    await page.locator('#inspector a[href="https://example.org/list"]').count(),
    "Missing search links",
  );
  check(
    (await page.locator("#inspector table").count()) === 2 &&
      (await page.locator("#inspector caption").innerText()) ===
        "Departure table" &&
      (await page.locator('#inspector td[colspan="2"]').innerText()) ===
        "All times local" &&
      (await page.locator("#inspector td strong").innerText()) === "B" &&
      (await page.locator("#inspector sup").innerText()) === "[1]" &&
      (await page.locator("#inspector thead th").count()) === 2 &&
      !(await page
        .locator('#inspector img,#inspector a[href^="javascript:"]')
        .count()),
    "Search card lost safe Markdown tables",
  );
  check(
    await page.locator(`#inspector a[href="#case=${priorCaseId}"]`).count(),
    "Missing prior case links",
  );
  await page.locator("#dismiss").click();
  check(
    !(await page.isVisible("#citation-preview")),
    "Closing an inspector opened a preview under the stationary pointer",
  );
  await page.locator(`#node-${ids.passage}`).press("Enter");
  check(
    !(await page
      .locator("#inspector")
      .getByText(/^Characters /)
      .count()),
    "Raw character offsets",
  );
  const pin = page.locator("#inspector [data-pin]");
  check(
    await pin.evaluate((button) => {
      const box = button.getBoundingClientRect();
      const close = document.getElementById("dismiss")!.getBoundingClientRect();
      const icon = button.querySelector("svg")!.getBoundingClientRect();
      return (
        box.height === close.height &&
        box.width === close.width &&
        box.top === close.top &&
        box.right <= close.left &&
        icon.width === icon.height &&
        icon.width >= 16 &&
        getComputedStyle(button).borderTopWidth === "0px"
      );
    }),
    "Pin should match Close without shrinking its icon",
  );
  await pin.hover();
  const tip = pin.getByRole("tooltip");
  check(await tip.isVisible(), "Pin hover hint");
  await page.mouse.move(0, 0);
  await pin.focus();
  check(await tip.isVisible(), "Pin focus hint");
  await pin.press("Escape");
  check(
    (await tip.isHidden()) && (await pin.isVisible()),
    "Escape should close only the hint",
  );
  check(
    await page.locator("#inspector mark").count(),
    "Missing evidence highlight",
  );
  check(
    (await page.innerText("#inspector p")).length === 480,
    "Unbounded passage",
  );
  await page.locator("#dismiss").click();
  await page.locator(`#node-${ids.second}`).press("Enter");
  const table = page.locator("#inspector table");
  check(
    (await table.isVisible()) &&
      (await table.locator("thead th").allTextContents()).join() ===
        "Flight,Time" &&
      (await table.locator("sup").innerText()) === "7" &&
      (await table.locator("mark").allTextContents()).join() === "NB24,Noon" &&
      (await table.locator("tbody tr").count()) < 48,
    "Render only the table excerpt and highlight the quoted row",
  );
  await page.click("#dismiss");
  await page.locator(`#node-${ids.source}`).press("Enter");
  check(
    await page.locator("#inspector").evaluate((el) => {
      const content = el.querySelector(".report-body");
      const links = [...el.querySelectorAll("a")];
      return (
        links.length === 2 &&
        links.every(
          (a) =>
            a.compareDocumentPosition(content!) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        )
      );
    }),
    "Source actions must precede the saved text",
  );
  await page.locator("#message").fill("Check the dispatch log");
  await page.locator("#dismiss").click();
  await page.locator(`#node-${ids.fact}`).press("Enter");
  check(
    (await page.locator("#inspector").innerText()).includes("Contradicts"),
    "Finding lacks relationship",
  );
  check(
    (await page.innerText("#inspector > small:first-child")).endsWith(
      " · Finding · Contradicts",
    ),
    "Keep actor and assessment out of the finding header",
  );
  check(
    !(await page.locator("#enlarge, #reading").count()),
    "Redundant expansion action",
  );
  check(
    (await page.locator("#inspector").innerText()).includes("Unsupported"),
    "Missing stance",
  );
  check(
    (await page
      .locator("#inspector .connection-group small")
      .filter({ hasText: /^Evidence$/ })
      .count()) === 1 &&
      (await page
        .locator("#inspector .connection-group")
        .filter({ hasText: "Evidence" })
        .locator(".chip")
        .count()) === 2,
    "Group evidence under one heading",
  );
  check(
    (await page
      .locator(`#inspector .citation[data-node="${ids.passage}"]`)
      .count()) === 1,
    "Finding needs inline passage chip",
  );
  await Promise.all([
    page.locator("#send").click(),
    page.waitForResponse(
      (r) => r.url().endsWith(casePath) && r.request().method() === "POST",
    ),
  ]);
  if (requests[1]?.target !== ids.source) throw Error("Draft target moved");
  await page.reload();
  await page.locator(`#node-${ids.source}`).press("Enter");
  await page.getByRole("link", { name: "Original ↗" }).waitFor();
  await page.locator("#dismiss").click();
  await page.locator("#notes-close").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(`#node-${ids.cargo}`).press("Enter");
  await page.locator("#notes-toggle").click();
  await page.locator("#message").fill("#04 Check the date");
  await page.locator("#message").press("Shift+Enter");
  check(
    (await page.inputValue("#message")).includes("\n"),
    "Shift+Enter lost the line break",
  );
  await Promise.all([
    page.locator("#message").press("Enter"),
    page.waitForResponse(
      (r) => r.url().endsWith(casePath) && r.request().method() === "POST",
    ),
  ]);
  if (requests[2]?.target !== ids.source || requests[2].action !== "message")
    throw Error("Correction lost its target");
  return finish();
}
