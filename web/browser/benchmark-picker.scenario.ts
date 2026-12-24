import type { Page } from "playwright-core";
import { claim, setup } from "./fixture.ts";

export default async function (page: Page) {
  const { check, finish, requests } = await setup(page);
  check(
    !(await page.locator("#activity").count()),
    "Unexpected activity toggle",
  );
  await page.click("#more");
  if (await page.isVisible("#browse-averitec"))
    throw Error("AVeriTeC belongs in Advanced");
  await page.click("#advanced summary");
  if (!(await page.isVisible("#advanced #browse-averitec")))
    throw Error("Missing AVeriTeC menu item");
  await page.click("#browse-averitec");
  if (!(await page.locator("#benchmark-list table").count()))
    throw Error("Missing comparison table");
  await page.locator("#benchmark-list tbody").nth(1).waitFor();
  if (
    (await page
      .locator("#benchmark-list tbody")
      .first()
      .locator("td")
      .nth(7)
      .innerText()) !== "–"
  )
    throw Error("Missing empty format placeholder");
  const cells = page
    .locator("#benchmark-list tbody")
    .nth(1)
    .locator("tr:first-child td");
  for (const value of [
    "Pat",
    "CA",
    "Bay News",
    "Numerical Claim",
    "Consultation",
    "No",
    "Boolean",
    "Extractive",
    "Video",
    "PDF",
  ])
    check(
      (await cells.allInnerTexts()).some((text) => text.includes(value)),
      "Missing metadata " + value,
    );
  const example = page.getByRole("button", {
    name: "Use as example",
    exact: true,
  });
  const full = page.getByRole("button", {
    name: "Full reference",
    exact: true,
  });
  if (!(await page.getByRole("columnheader", { name: "Options" }).count()))
    throw Error("Missing Options column");
  check(
    await example
      .first()
      .locator("svg")
      .evaluate(
        (svg: SVGSVGElement) =>
          svg.getBoundingClientRect().width === svg.width.baseVal.value,
      ),
    "Action icon squeezed by button padding",
  );
  await page.setViewportSize({ width: 1440, height: 480 });
  await example.nth(1).evaluate((el) => el.scrollIntoView({ block: "end" }));
  await example.nth(1).hover();
  const tipBox = (await page.locator("#benchmark-tip").boundingBox())!,
    iconBox = (await example.nth(1).boundingBox())!;
  check(
    tipBox.y + tipBox.height <= iconBox.y ||
      tipBox.y >= iconBox.y + iconBox.height,
    "Tooltip covers action",
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await example.first().hover();
  await page
    .getByRole("tooltip")
    .filter({ hasText: "Use as example" })
    .waitFor();
  await full.first().focus();
  await page
    .getByRole("tooltip")
    .filter({ hasText: "Full reference" })
    .waitFor();
  await page.keyboard.press("Escape");
  check(
    (await page.isVisible("#benchmark")) &&
      !(await page.isVisible("#benchmark-tip")),
    "Escape closed browser with tip open",
  );
  await page.uncheck("#benchmark-details");
  check(!(await cells.nth(1).isVisible()), "Details still visible");
  await page.check("#benchmark-details");
  check(
    !(await page.getByText("Cargo flights continued.").count()),
    "Reference visible before reveal",
  );
  const tabs = page.getByRole("tab");
  if (
    (await tabs.allTextContents()).map((s) => s.trim()).join(",") !==
    "AVeriTeC,DRUID,MultiFC,FACTCK.BR"
  )
    throw Error("Expected one tab per dataset");
  const description = page.locator("#benchmark-description");
  async function selected(name: string, source: string, phrase: string) {
    check(
      (await page.getByRole("tab", { name, selected: true }).count()) === 1,
      "Wrong active tab " + name,
    );
    check(
      (await description.innerText()).includes(phrase) &&
        (await description.locator("a:visible").getAttribute("href"))!.includes(
          source,
        ),
      "Missing description or link for " + name,
    );
  }
  await selected(
    "AVeriTeC",
    "fever.ai",
    "explaining each verdict (dev set only)",
  );
  await tabs.first().press("ArrowRight");
  await selected("DRUID", "copenlu/druid", "contradict a claim (single split)");
  await page.getByText("Airport open", { exact: true }).waitFor();
  check(
    !(await page.getByText("Cargo only").count()),
    "DRUID reference leaked",
  );
  check(
    (await page.getByRole("columnheader", { name: "Passages" }).isVisible()) &&
      (await page.getByRole("cell", { name: "3", exact: true }).isVisible()),
    "DRUID comparison missing",
  );
  const claimText = page.locator("#benchmark-list tbody p").first();
  const claimBox = (await claimText.boundingBox())!;
  await page.mouse.move(claimBox.x + 2, claimBox.y + claimBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(claimBox.x + 50, claimBox.y + claimBox.height / 2);
  await page.mouse.up();
  check(
    (await page.evaluate(() => !!getSelection()!.toString())) &&
      !(await page.isVisible("#benchmark-reference")),
    "Selecting claim text opened a reference",
  );
  await claimText.click();
  if (!(await page.isVisible("#benchmark-reference")))
    throw Error("Clicking the claim did not open the reference");
  await page.getByText("Cargo only", { exact: true }).waitFor();
  check(
    (await page.innerText("#benchmark-reference")).includes(
      "insufficient-supports",
    ),
    "Missing stance",
  );
  await page.keyboard.press("Escape");
  check(
    await full.evaluate((b) => document.activeElement === b),
    "Lost row focus",
  );
  await page.locator("#benchmark-tip").waitFor({ state: "hidden" });
  await page.getByRole("tab", { name: "MultiFC" }).click();
  await selected(
    "MultiFC",
    "pszemraj/multi_fc",
    "rating system (dev set only)",
  );
  await page.getByText("Bay development", { exact: true }).waitFor();
  check(
    (await page.innerText("#benchmark-count")) === "1 / 1",
    "Expected only MultiFC development cases",
  );
  await page.getByRole("cell", { name: "Lee" }).click();
  await page.getByText("Mostly true", { exact: true }).waitFor();
  await page.click("#close-reference");
  check(
    await page.getByRole("cell", { name: "travel, flights" }).isVisible(),
    "Category list shown as raw data",
  );
  check(
    await page.getByRole("cell", { name: "Lee" }).isVisible(),
    "MultiFC metadata missing",
  );
  await tabs.last().click();
  await selected("FACTCK.BR", "jghm-f/FACTCK.BR", "Brazilian fact-checks");
  await page.getByText("Aeroporto aberto", { exact: true }).waitFor();
  check(
    !(await page.getByText("Verdadeiro").count()),
    "FACTCK.BR rating leaked",
  );
  await claimText.click();
  await page.getByText("Verdadeiro", { exact: true }).waitFor();
  await page.click("#close-reference");
  await tabs.last().press("Home");
  await selected(
    "AVeriTeC",
    "fever.ai",
    "explaining each verdict (dev set only)",
  );
  await page.locator("#benchmark-list tbody").nth(1).waitFor();
  await page.fill("#benchmark-search", "averitec-17");
  check(
    (await page.locator("#benchmark-list tbody").count()) === 1,
    "Search failed",
  );
  await full.press("Enter");
  await page.getByText("Cargo flights continued.").waitFor();
  check(
    await page.locator("#benchmark-reference:modal").isVisible(),
    "Reference isn't modal",
  );
  check(
    (await page
      .locator('#benchmark-reference a[href="https://example.org/log"]')
      .count()) === 1 &&
      !(await page
        .locator('#benchmark-reference a[href^="javascript:"]')
        .count()),
    "Unsafe or missing source",
  );
  await page.click("#dismiss-reference");
  check(
    (await page.inputValue("#benchmark-search")) === "averitec-17",
    "Search lost on return",
  );
  const shuffle = page.getByRole("button", { name: "Shuffle", exact: true });
  if (!(await shuffle.count())) throw Error("Missing shuffle control");
  check(await shuffle.isDisabled(), "Shuffle enabled for one match");
  await page.fill("#benchmark-search", "averitec-");
  const claims = page.locator("#benchmark-list tbody p");
  const before = await claims.allTextContents();
  await shuffle.click();
  check(
    (await claims.allTextContents()).join("|") ===
      before.toReversed().join("|") &&
      (await page.inputValue("#benchmark-search")) === "averitec-" &&
      (await page.isVisible("#benchmark")) &&
      !(await page.inputValue("#claim")) &&
      !requests.length,
    "Shuffle changed the search or claim, lost a case or left the same order",
  );
  await page.fill("#benchmark-search", "");
  check(
    (await claims.first().innerText()) === before[1],
    "Clearing search lost shuffled order",
  );
  await shuffle.click();
  check(
    (await claims.first().innerText()) === before[0],
    "Repeated shuffle did not reorder cases",
  );
  await page.fill("#benchmark-search", "No such case");
  check(
    await page.isDisabled("#benchmark-shuffle"),
    "Shuffle enabled without matches",
  );
  await page.fill("#benchmark-search", "averitec-3");
  await page.route(
    "**/api/averitec/3",
    (route) => route.fulfill({ status: 404, json: {} }),
    { times: 1 },
  );
  await full.click();
  await page.getByText(/Reference unavailable/).waitFor();
  await page.keyboard.press("Escape");
  await page.route("**/api/averitec/3", (route) =>
    route.fulfill({
      json: { claim: "Other fictional case", label: "Supported" },
    }),
  );
  await full.click();
  await page.waitForSelector("#benchmark-reference strong");
  await page.keyboard.press("Escape");
  await page.fill("#benchmark-search", "averitec-17");
  await example.click();
  check(
    !(await page.isVisible("#benchmark-reference")),
    "Use as example also opened a reference",
  );
  await page.waitForSelector("#sample-id");
  check(
    (await page.innerText("#sample-id")).includes("13/05/2025 00:00 UTC"),
    "Missing Exa date",
  );
  check(
    !requests.length && (await page.inputValue("#claim")) === claim,
    "Selected case did not stay a draft",
  );
  await page.fill("#claim", "My draft");
  await page.click("#context-toggle");
  await page.fill("#source-place", "North Bay");
  await page.setInputFiles("#files", {
    name: "draft.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("North Bay"),
  });

  await page.evaluate(() => (window.confirm = () => false));
  await page.click("#more");
  await page.click("#advanced summary");
  await page.click("#browse-averitec");
  await example.first().click();
  await page.keyboard.press("Escape");
  check(
    (await page.inputValue("#claim")) === "My draft" &&
      !(await page.isVisible("#sample-id")),
    "Draft lost or mislabeled",
  );
  await page.evaluate(() => (window.confirm = () => true));
  await page.click("#more");
  await page.click("#advanced summary");
  await page.click("#browse-averitec");
  await page.fill("#benchmark-search", "averitec-17");
  await example.first().click();
  await page.waitForSelector("#sample-id");
  check(
    (await page.innerText("#sample-id")).startsWith("averitec-17") &&
      (await page.inputValue("#claim")) === claim &&
      !(await page.inputValue("#source-place")) &&
      !(await page.locator("#uploads button").count()) &&
      !requests.length,
    "Example ignored filter, inherited draft context or submitted",
  );
  await page.click("#context-toggle");
  await page.setInputFiles("#files", {
    name: "note.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("abc"),
  });
  await page.evaluate(() => {
    const read = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (file) {
      window.finishRead = () => read.call(this, file);
    };
  });
  await page.click("#begin");
  await page.fill("#claim", "An unrelated draft");
  await page.evaluate(() => window.finishRead());
  await page.waitForSelector("#node-claim");
  check(
    requests[0]?.benchmark === true && !requests[0].sampleId,
    "Local benchmark lost its blind flag",
  );
  return finish();
}
