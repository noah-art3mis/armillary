import type { Page } from "playwright-core";
import { savedCaseId, chooseModel, setup } from "./fixture.ts";

export default async function (page: Page) {
  const { check, deletions, finish } = await setup(page);
  await chooseModel(page, check, "openrouter");
  await page.click("#home-library");
  await page.locator("#saved[open] #cases svg circle").first().waitFor();
  const thumbnail = page.locator("#cases svg");
  const fills = await thumbnail
    .locator("circle")
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).fill));
  check(new Set(fills).size === 3, "Missing finding colours in saved graph");
  const dots = await thumbnail
    .locator("circle")
    .evaluateAll((els: SVGCircleElement[]) =>
      els.map((el) => [el.cx.baseVal.value, el.cy.baseVal.value]),
    );
  if (
    dots.length !== 3 ||
    dots[0][0] === dots[1][0] ||
    dots[1][1] === dots[2][1]
  )
    throw Error("Expected a branching constellation thumbnail");
  if (await page.isVisible("#saved input[type=search]"))
    throw Error("Saved search still visible");
  if ((await page.innerText("#cases a")) !== "Old case")
    throw Error("Saved link includes metadata");
  const bin = page.getByRole("button", { name: "Delete investigation" });
  const panel = page.locator("#delete-case");
  await bin.click();
  await panel.getByText("External copies are not affected.").waitFor();
  if ((await bin.getAttribute("aria-expanded")) !== "true")
    throw Error("Delete control does not indicate the pending investigation");
  await panel.getByText("Cancel").click();
  if (
    deletions.length ||
    (await panel.isVisible()) ||
    (await bin.getAttribute("aria-expanded")) !== "false"
  )
    throw Error("Cancel must dismiss without deleting");
  await bin.click();
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/api/cases")),
    panel.getByRole("button", { name: "Delete" }).click(),
  ]);
  await page.getByText("No saved investigations").waitFor();
  if (
    deletions.length !== 1 ||
    !deletions[0].endsWith("/api/cases/" + savedCaseId)
  )
    throw Error("Expected only the confirmed investigation to be deleted");
  await page.click("#close-saved");
  check(
    (await page
      .locator("#provider")
      .evaluate((e: HTMLButtonElement) => e.value)) === "openrouter",
    "Deleted case reset provider",
  );
  return finish();
}
