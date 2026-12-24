import {
  ids,
  chooseModel,
  claim,
  failed,
  incidentId,
  setup,
} from "./fixture.js";

export default async function (page) {
  const { check, data, finish, problems, requests } = await setup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#claim").fill(claim);
  if (await page.isHidden("#source-date")) await page.click("#context-toggle");
  await page.fill("#source-date", "31/02/2025 22:15");
  await page.click("#begin");
  check(
    (await page.innerText("#error")).includes("DD/MM/YYYY"),
    "Missing invalid time message",
  );
  await page.fill("#source-date", "12/05/2025 22:15");
  await page.click("#context-toggle");
  await page.locator("#files").setInputFiles({
    name: "note.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("abc"),
  });
  async function setBudget(value) {
    await page.click("#funding-button");
    await page.fill("#budget", value);
    await page.click("#close-settings");
  }
  await setBudget("0.5");

  failed(data);
  await page.evaluate(() => {
    const read = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (file) {
      window.finishRead = () => read.call(this, file);
    };
  });
  await page.locator("#claim").press("Shift+Enter");
  check(
    (await page.inputValue("#claim")).includes("\n"),
    "Missing multiline draft",
  );
  await page.locator("#claim").press("Enter");
  await chooseModel(page, check, "openrouter", 1);
  check(
    await page.locator("#begin").isDisabled(),
    "Provider change enabled duplicate submission",
  );
  await setBudget("2");
  await page.locator("#claim").fill("Next claim");
  await page.evaluate(() => window.finishRead());

  await page.locator(`#node-${ids.claim}`).waitFor();
  check(
    (await page.innerText("#status")).includes("Investigation interrupted") &&
      !(await page.isVisible("#error")),
    "Interruption should use the status row",
  );
  if (!(await page.isVisible("#activity"))) await page.click("#notes-toggle");
  await page.locator("#activity").click();
  check(
    (await page.innerText("#conversation")).includes(incidentId),
    "Missing failure history",
  );
  const incident = page
    .locator("#conversation article")
    .filter({ hasText: incidentId });
  check(
    await incident.evaluate((row) => {
      const parts = Array.from(row.children, (el) =>
        el.getBoundingClientRect(),
      );
      return parts.every((r, i) => !i || r.top >= parts[i - 1].bottom);
    }),
    "Incident details overlap",
  );
  await page.locator("#activity").click();
  if (
    requests[0].endPublishedDate !==
      (await page.evaluate(() => new Date("2025-05-12T22:15").toISOString())) ||
    requests[0].provider !== "openrouter" ||
    requests[0].modelId !== "deepseek/deepseek-v4.1-flash-1214" ||
    requests[0].searchProvider !== "exa" ||
    requests[0].budget !== 0.5 ||
    requests[0].files[0].data !== "YWJj"
  )
    problems.push("Submission lost file or budget");
  await page.locator("#notes-close").click();
  await page.locator("#zoom-in").click();
  if (await page.evaluate(() => "held" in window))
    throw Error("Zoom wrote camera state to window");
  await page.locator("#symbol").click();
  await page.locator("#claim").waitFor();
  check(
    (await page.locator("#claim").inputValue()) === "Next claim",
    "Cleared new draft",
  );
  await page.click("#home-library");
  await page.locator("#cases a").click();
  await page.locator(`#node-${ids.claim}`).waitFor();
  check(
    (await page.locator("#spent").innerText()).includes("charge unconfirmed"),
    "Missing unknown cost warning",
  );
  if (
    (await page.locator("#change-budget").isVisible()) &&
    (await page.getByRole("button", { name: "Resume" }).isVisible())
  ) {
    await page.locator("#change-budget").click();
    await page.locator("#amount").fill("1.5");
    await page.getByRole("button", { name: "Apply" }).click();
    await page.click("#more");
    await page.click("#replay");
    await page.locator("#end").click();
    await Promise.all([
      page.locator("#run").click(),
      page.waitForResponse((r) => r.request().method() === "POST"),
    ]);
    check(
      requests.at(-1).budget === 1.5 && requests.at(-1).action === "resume",
      "Failed resume lost budget",
    );
  } else problems.push("Failed case cannot resume with new budget");
  return finish();
}
