import type { Investigation } from "../../domain/events.ts";
import { deliverSnapshot, installStream } from "./page.ts";
import type { Page } from "playwright-core";
import { check } from "./page.ts";
export async function archiveUpdates(page: Page) {
  const api = "/api/cases/" + page.url().split("#case=")[1];
  await page.addInitScript(installStream);
  const initialSnapshot = Promise.withResolvers<Investigation>();
  await page.route("**" + api, async (route) => {
    const response = await route.fetch();
    const data: Investigation = await response.json();
    initialSnapshot.resolve(data);
    await route.fulfill({ json: { ...data, status: "running" } });
  });
  await page.reload();
  await page.waitForSelector("#node-claim");
  const busy = () =>
    page
      .locator("#node-claim")
      .evaluate((el) =>
        [el.ariaBusy, getComputedStyle(el, "::after").animationName].join("/"),
      );
  const spinner = () =>
    page
      .locator("#status")
      .evaluate((el) => getComputedStyle(el, "::before").animationName);
  check((await spinner()) === "investigating", "Running indicator missing");
  check((await busy()) === "true/source-sweep", "Loading gradient missing");
  await page.emulateMedia({ reducedMotion: "reduce" });
  check(
    (await spinner()) === "none" && (await busy()) === "true/none",
    "Loading gradient ignores motion preference",
  );
  const fixture = await initialSnapshot.promise;
  const passage = fixture.events.find((e) => e.id === "e7");
  if (!passage) throw Error("Airport fixture is missing cargo evidence");
  await page.evaluate(deliverSnapshot, {
    ...fixture,
    events: [...fixture.events, { ...passage, id: "e99" }].map((e) =>
      e.type === "report"
        ? {
            ...e,
            detail:
              "The airport counted flights [source-e3, source-e7]. Annual reports give 1,123 cargo flights at 30 June 2008, 1,250 at 30 June 2009, 1,289/1,290 at 30 June 2010 and 1,325 at 30 June 2011 [source-e3, e7], and the airport revised its counting method. Total flights rose from 2,002 (2008) to 2,341 (2011) [source-e7, e99]. Unverified [source-e7, source-e4].\n\nThe records do not show 10 flights on 1 May 2024 and 20 on 2 May 2024 [source-e3].",
          }
        : e,
    ),
  });
  await page.click("#open-report");
  const answer = page.locator("#report .report-entry .report-body").first();
  check(
    (await answer.innerText()).includes("The records do not show 10 flights"),
    "Negated figures presented as observations",
  );
  check(
    (await answer.locator("table tbody tr").count()) === 4 &&
      (await answer.innerText()).includes("1,289/1,290"),
    "Dated series lost its rows or alternative values",
  );
  check(
    (await answer.locator(".citation[data-node=e7]").count()) === 3 &&
      (await answer.innerText()).includes("[source-e7, source-e4]") &&
      (await answer.innerText()).includes("2,341"),
    "Source and passage citations or total lost",
  );
  await page.click("#dismiss-report");
  check(
    !(await page.locator("#status[data-running]").count()) &&
      (await busy()) === "false/none",
    "Loading gradient stuck",
  );
  await page.unrouteAll();

  const portugueseSnapshot = Promise.withResolvers<Investigation>();
  await page.route("**" + api, async (route) => {
    const response = await route.fetch();
    const data: Investigation = await response.json();
    data.title = data.events[0].title =
      "O aeroporto fechou para todos os voos em maio?";
    data.status = "running";
    const original = data.events.find((e) => e.type === "report");
    if (!original) throw Error("Airport fixture is missing its assessment");
    data.events.push({
      ...original,
      id: "e90",
      title: "Um voo de carga decolou em maio",
      detail: "O aeroporto não fechou para todos os voos.",
    });
    portugueseSnapshot.resolve(data);
    await route.fulfill({ response, json: data });
  });
  await page.reload();
  await page.waitForSelector("#node-claim");
  check(
    (await page.innerText("#open-report")) === "Abrir relatório",
    "Portuguese case language",
  );
  check(
    (await page.locator(".point[data-kind=Verdict]").count()) === 1 &&
      (await page.isVisible("#node-e90")),
    "Only the latest verdict should appear",
  );
  await page.click("#open-report");
  check(
    (await page.locator("#report summary").allTextContents()).includes(
      "Avaliações anteriores",
    ),
    "Missing assessment history",
  );
  await page.click("#report summary");
  const portuguese = await portugueseSnapshot.promise;
  const historical = portuguese.events.find((e) => e.type === "report")!.id;
  await page.click('#report details .chip[data-node="' + historical + '"]');
  await page.evaluate(deliverSnapshot, {
    ...portuguese,
    status: "paused",
    uncertain: true,
    error: "Budget reached. Review spending before resuming.",
  });
  const problems = [];
  if (
    !(await page.locator("#status[data-paused]").count()) ||
    (await spinner()) !== "none"
  )
    problems.push("Missing paused indicator");
  if ((await page.getAttribute("#inspector", "data-event")) !== historical)
    problems.push("Historical selection changed");
  if (
    !(await page.getAttribute("#node-e90", "aria-label"))!.includes("Refutada")
  )
    problems.push("English verdict label");
  if (
    !(await page.innerText("#spent")).includes("cobrança não confirmada") ||
    !(await page.innerText("#error")).includes("Orçamento")
  )
    problems.push("English spending messages");
  check(!problems.length, problems.join(", "));
  await page.keyboard.press("Escape");
  await page.click("#dismiss-report");
  await page.click("#more");
  check(
    (await page.isVisible("#language-field svg")) &&
      (await page.locator("#language-field + #appearance").count()) === 1 &&
      (await page
        .locator("#language")
        .evaluate(
          (select) =>
            select.getBoundingClientRect().left >=
              select
                .closest("label")!
                .querySelector("span")!
                .getBoundingClientRect().right &&
            getComputedStyle(select).appearance === "none" &&
            getComputedStyle(select.parentElement!, "::after").content !==
              "none",
        )),
    "Language picker needs icon and shared chevron",
  );
  await page.selectOption("#language", "es");
  check(
    (await page.innerText("#open-report")) === "Abrir informe",
    "Spanish controls",
  );
  await page.reload();
  await page.waitForSelector("#node-claim");
  check(
    (await page.innerText("#open-report")) === "Abrir informe" &&
      (await page.innerText("#report-title")) ===
        "Um voo de carga decolou em maio",
    "Language persisted without translating the source",
  );
  await page.click("#more");
  await page.selectOption("#language", "auto");
  await page.unrouteAll();
  for (const title of ["Original case", "Another case"]) {
    await page.evaluate((title) => {
      const at = "2026-01-01T00:00:00Z";
      const data = {
        format: "armillary/local-investigation",
        title,
        provider: "chatgpt",
        modelId: "saved-model",
        status: "done",
        updatedAt: at,
        cost: 0,
        events: [{ id: "claim", type: "claim", title, at }],
      };
      const input = document.querySelector<HTMLInputElement>("#archive")!,
        files = new DataTransfer();
      files.items.add(
        new File([JSON.stringify(data)], "case.json", {
          type: "application/json",
        }),
      );
      input.files = files.files;
      input.dispatchEvent(new Event("change"));
    }, title);
    await page
      .waitForFunction(
        (title) => document.querySelector("#case-title")!.textContent === title,
        title,
      )
      .catch(() => {
        throw Error("Failed archive import " + title);
      });
    await page.click("#open-report");
    const details = page.locator("#report .report-costs");
    if (await details.evaluate((el: HTMLDetailsElement) => el.open))
      throw Error("New archive inherited expanded costs");
    await details.locator("summary").click();
    await page.click("#dismiss-report");
  }
}
