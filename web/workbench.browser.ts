import type { Investigation } from "../domain/events.ts";
import { deliverSnapshot, installStream } from "./browser/page.ts";
// Run against a populated local airport case in a disposable browser.
import type { Page } from "playwright-core";

export default async (page: Page) => {
  const check = (ok: unknown, message: string) => {
    if (!ok) throw Error(message);
  };
  await page.addInitScript(() => {
    window.addEventListener("error", (event) => {
      if (event.message.includes("ResizeObserver loop"))
        document.documentElement.dataset.resizeError = event.message;
    });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.reload();
  await page.locator("#node-claim").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  check(
    !(await page.locator("html").getAttribute("data-resize-error")),
    "Airport startup triggered a ResizeObserver loop",
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.locator("#node-claim").waitFor();
  check(
    (await page.locator("#example .graph-controls [data-layout]").count()) ===
      2,
    "Missing layout pair",
  );
  check(
    (await page.innerText("#status")).includes("Refuted"),
    "Completed case must show its verdict",
  );
  check(
    await page.evaluate(() => {
      const map = document.querySelector(".map");
      return (
        document.elementFromPoint(
          document.querySelector("#status")!.getBoundingClientRect().right + 10,
          document
            .querySelector("#example .graph-controls")!
            .getBoundingClientRect().bottom - 15,
        ) === map
      );
    }),
    "Graph should be interactive beside the toolbar",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const steady = await page.evaluate(() => {
    const n = document.querySelector("#node-e1")!;
    const w = n.getBoundingClientRect().width;
    document
      .querySelector<HTMLButtonElement>("#example [data-layout=Constellation]")!
      .click();
    return Math.round(n.getBoundingClientRect().width) === Math.round(w);
  });
  check(steady, "Node width jumps on first frame");
  await page.waitForSelector("#example .map:not([data-moving])");
  await page.click("#open-evidence");
  const branches = page.locator("#branches-toggle");
  check(
    (await branches.isVisible()) && (await branches.isDisabled()),
    "Keep branches visible and disabled in Evidence",
  );
  check(
    await page.locator("#example .edge[data-leaving]").count(),
    "Edges vanished before their nodes moved",
  );
  await page.waitForSelector("#example .map:not([data-moving])");
  check(
    !(await page.locator("#example .edge[data-leaving]").count()),
    "Old edges remain after motion",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.click("#open-investigation");
  check(await branches.isEnabled(), "Restore branch controls in Investigation");
  await page.click("#example [data-layout=Pyramid]");
  const sheet = page.locator("#notes");
  check(
    (await sheet.getByRole("tab").allTextContents()).join("|") ===
      "Log|Nodes" && !(await page.locator("#nodes-toggle").count()),
    "Expected a single Nodes tab in place of the drawer and type tabs",
  );
  const nodesTab = sheet.getByRole("tab", { name: "Nodes" });
  await nodesTab.click();
  const sources = sheet
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: "Source" }) });
  const source = sources.locator(".case-match").first();
  check(
    !(await sheet.locator(".case-results details[open]").count()),
    "Nodes should start with all groups collapsed",
  );
  await sources.locator("summary").click();
  check(await source.isVisible(), "Missing source card");
  await sources.locator("summary").click();
  check(await source.isHidden(), "Sources did not collapse");
  const search = sheet.getByRole("searchbox");
  await search.fill("nb24");
  check(
    (await source.isVisible()) &&
      (await sheet.locator(".case-match").count()) === 4,
    "Search should find the finding, assertion, source and observation",
  );
  await search.press("Enter");
  await search.press("Escape");
  check(
    (await sheet.isHidden()) && (await page.isVisible("#detail-title")),
    "Escape in search should close only the sheet",
  );
  await page.click("#notes-toggle");
  check(
    (await page.innerText("#inspector")).includes("NB24"),
    "Source search lost the matching card",
  );
  await sheet.getByRole("tab", { name: "Log" }).click();
  check((await search.inputValue()) === "nb24", "Tab change lost the search");
  await search.fill("");
  await nodesTab.click();
  check(await source.isHidden(), "Search lost collapsed groups");
  await sources.locator("summary").click();
  await sheet.getByRole("tab", { name: "Log" }).click();
  await page.click("#dismiss");
  await page.click("#more");
  check(
    (await page.isVisible("#save")) && !(await page.isVisible("#download")),
    "Only case data should be visible before expanding Advanced",
  );
  for (const [button, filename] of [
    ["#save", "case.json"],
    ["#download", "graph.jsonld"],
  ]) {
    if (button === "#download") {
      await page.click("#more");
      await page.click("#advanced summary");
      check(
        (await page.innerText(button)) === "Export knowledge graph",
        "Missing knowledge graph label",
      );
    }
    const downloaded = page.waitForEvent("download");
    await page.click(button);
    check(
      (await downloaded).suggestedFilename() === filename,
      "Incorrect file for " + button,
    );
  }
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
  check(
    (await page.isVisible("#case-title")) &&
      (await page.innerText("#case-title")).includes(
        "North Bay Airport closed to all flights",
      ),
    "Missing investigation title",
  );
  check(
    (await page.locator("#trace,#skip").count()) === 0,
    "Evidence trace controls remain",
  );
  check(
    (await page
      .locator("#conversation .journal-item > small")
      .filter({ hasText: /^#\d+ · \S/ })
      .count()) === (await page.locator("#conversation .journal-item").count()),
    "Timeline IDs missing",
  );
  check(
    !(await page
      .locator("#conversation small")
      .filter({ hasText: /· complete$/ })
      .count()),
    "Redundant completion label",
  );
  const sourceCard = page.locator('.point[data-kind="Source"]').first();
  await sourceCard.hover();
  check(await page.isVisible("#citation-preview h3"), "Graph hover is delayed");
  const pop = page.locator("#citation-preview");
  check(
    await pop
      .locator("[data-pin]")
      .evaluate(
        (el: HTMLButtonElement) =>
          !el.innerText &&
          el.querySelector("svg") &&
          el.getAttribute("aria-label") === "Pin" &&
          el.getBoundingClientRect().right >
            el.closest("#citation-preview")!.getBoundingClientRect().right - 25,
      ),
    "Expected icon at right",
  );
  const rect = (await pop.boundingBox())!;
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2, {
    steps: 12,
  });
  check(
    (await pop.isVisible()) && (await pop.evaluate((p) => p.matches(":hover"))),
    "Moving into preview dismissed it",
  );
  await page.mouse.move(0, 0);
  check(!(await pop.isVisible()), "Hover stuck");
  await sourceCard.click();
  check(
    !(await page.isVisible("#detail")) && (await pop.isVisible()),
    "Mouse click reopened inspector",
  );
  await pop.locator("[data-pin]").click();
  const pin = page.locator(".pinned-card").first();
  const handle = pin.locator("[data-move]");
  const startPin = (await handle.boundingBox())!;
  check(startPin && (await pin.isVisible()), "Card did not pin");
  const px = startPin.x + startPin.width / 2,
    py = startPin.y + startPin.height / 2;
  await page.mouse.move(px, py);
  await page.mouse.down();
  await page.mouse.move(page.viewportSize()!.width - 1, py + 32, { steps: 5 });
  await page.mouse.up();
  check(
    (await handle.boundingBox())!.x > startPin.x,
    "Pinned card did not drag",
  );
  await page.locator("#node-claim").hover();
  check(
    (await pop.isVisible()) && (await pin.isVisible()),
    "Pin prevented comparison",
  );
  await pop.locator("[data-pin]").click();
  check(
    (await page.locator(".pinned-card").count()) === 2,
    "Lost previous card",
  );
  await page.locator(".pinned-card .close").last().click();
  await pin.locator(".close").click();
  for (const name of [
    "Did any flights leave on 12 May?",
    "Look for an actual departure.",
  ]) {
    const entry = page
      .locator("#conversation")
      .getByRole("button", { name, exact: true });
    await entry.press("Enter");
    check(
      (await page.innerText("#detail-title")) === name,
      "Wrong inspector for " + name,
    );
    await page.click("#dismiss");
  }
  check(
    (await page
      .locator(
        '.point[data-kind="Finding"] .glyph svg[data-relation="contradicts"]',
      )
      .count()) === 1,
    "Finding icon missing",
  );
  check(
    !(await page.locator("#conversation article > small svg").count()),
    "Unexpected log icons",
  );
  check(
    (await page
      .locator("#conversation article:first-child > small")
      .innerText()) === "#01 · Claim",
    "Redundant claim speaker",
  );
  check(
    (await page
      .locator("#conversation button")
      .filter({ hasText: /^Pursue/ })
      .count()) === 0,
    "Lead action remains in timeline",
  );
  for (const view of ["Constellation", "Pyramid"]) {
    await page.click(`#example [data-layout="${view}"]`);

    check((await page.getAttribute(".map", "data-view")) === view, view);
    const target = page.locator("#node-e1");
    const box = (await target.boundingBox())!;
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 3, y + 2, { steps: 3 });
    await page.mouse.move(x + 6, y);
    await page.mouse.up();
    check(!(await page.isVisible("#detail")), "Unexpected second inspector");
    await target.press("Enter");
    check(
      (await page.isVisible("#detail-title")) &&
        (await page.innerText("#detail-title")) ===
          "Did any flights leave on 12 May?",
      view + " small pointer movement swallowed selection",
    );
    await page.click("#dismiss");
    const next = (await target.boundingBox())!;
    const cx = next.x + next.width / 2,
      cy = next.y + next.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 7, cy);
    if (view === "Constellation") {
      const claim = (await page.locator("#node-claim").boundingBox())!;
      await page.mouse.move(
        claim.x + claim.width / 2,
        claim.y + claim.height / 2,
        { steps: 5 },
      );
      const moved = (await target.boundingBox())!;
      check(
        moved.x + moved.width <= claim.x ||
          moved.x >= claim.x + claim.width ||
          moved.y + moved.height <= claim.y ||
          moved.y >= claim.y + claim.height,
        "Dragged node covered the claim",
      );
    }
    await page.mouse.move(cx, cy);
    await page.mouse.up();
    check(
      !(await page.isVisible("#detail-title")),
      view + " dragging back selected the node",
    );
  }
  await page.click("#more");
  await page.click("#appearance summary");
  await page.selectOption("#theme", "Antares");
  await page.selectOption("#logo", "Horizon");
  await page.keyboard.press("Escape");
  check(await page.isHidden("#menu"), "Menu covers Nodes after Escape");
  if (await page.isHidden("#notes")) await page.click("#notes-toggle");
  await nodesTab.click();
  check(
    await page.locator("#notes summary strong").first().isVisible(),
    "Node groups missing",
  );
  check(
    await page
      .locator(".point")
      .filter({ hasText: "Check the passenger schedule" })
      .isVisible(),
    "Lead missing on simple map",
  );
  check(await page.isHidden("#compose"), "Log actions visible on Nodes");
  check(
    (await page.locator("#notes summary strong").allTextContents())
      .join("|")
      .startsWith(
        "Verdict|Claim|Question|Finding|Assertion|Source|Observation|Leads",
      ),
    "Node groups and lead count",
  );
  check(
    !(await sheet.locator("#order-path,#order-type,#activity").count()),
    "Redundant log controls",
  );
  await sheet.locator('summary[data-kind="Question"]').click();
  check(
    await sheet.locator(".case-match[data-node=e1]").isVisible(),
    "Missing question in Nodes",
  );
  check(
    await sheet.locator(".case-row:has([data-node=e1]) .read-more").isHidden(),
    "A three-line question should fit without Read more",
  );
  const leads = sheet.locator('details:has(> summary[data-kind="Leads"])');
  check(
    (await leads.locator("summary span").innerText()) === "1",
    "Lead count",
  );
  const lead = leads.getByRole("button", {
    name: /Check the passenger schedule/,
  });
  await leads.locator("summary").click();
  check(await lead.isVisible(), "Leads should be a group under By type");
  await leads.locator("summary").click();
  check(await lead.isHidden(), "Lead group should collapse");
  await leads.locator("summary").click();
  await lead.click();
  await page.locator("#detail-title").waitFor();
  check(
    (await page
      .locator("#inspector button")
      .filter({ hasText: /^Pursue/ })
      .count()) === 0,
    "Lead action remains in inspector",
  );
  await page.click("#connections");
  await page.locator("#relations[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.click("#dismiss");
  await sheet.getByRole("tab", { name: "Log" }).click();
  check(await page.isVisible("#compose"), "Log actions missing");
  await page.click("#open-report");
  const billing = page.locator("#report .report-costs");
  await billing.locator("summary").click();
  const total = billing.locator("td").last();
  await total.waitFor();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
  check(
    await total.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return (
        document
          .elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
          ?.closest("td") === el
      );
    }),
    "Expanding costs reveals the total above the report footer",
  );
  await billing.locator("summary").click();
  check(
    await page
      .locator(".journal-report section > h4")
      .first()
      .evaluate((section) => {
        const heading =
          section.nextElementSibling!.querySelector(":scope > h5");
        return (
          heading &&
          parseFloat(getComputedStyle(section).fontSize) >
            parseFloat(getComputedStyle(heading).fontSize)
        );
      }),
    "Report section and finding headings need distinct levels",
  );
  await page.click("#report .report-coverage summary");
  const heights = await page
    .locator("#report[open] .coverage")
    .first()
    .evaluate((table: HTMLTableElement) =>
      Array.from(table.rows, (r) => r.offsetHeight),
    );
  check(
    heights.length && heights.every((h) => h === heights[0]),
    "Short coverage groups stretched to fill the column",
  );
  await page.locator("#report[open] .chip").first().click();
  await page.locator("#detail-title").waitFor();
  await page.click("#dismiss");
  check(await page.isVisible("#report[open]"), "Report lost its place");
  await page.keyboard.press("Escape");
  check(
    (await page.isHidden("#report")) && (await sheet.isVisible()),
    "Escape in report should keep the sheet open",
  );
  await page.click("#more");
  await page.click("#replay");
  await page.locator("#node-claim").press("Enter");
  check(
    (await page.getAttribute("#play", "aria-label")) === "Play" &&
      (await page.isVisible("#detail-title")),
    "Replay did not pause for reading",
  );
  await page.click("#dismiss");
  await page.click("#play");
  await page.selectOption("#speed", "16");
  await page
    .waitForFunction(
      () =>
        Number(document.querySelector<HTMLInputElement>("#position")!.value) >
        0,
    )
    .catch(() => {
      throw Error("Replay never started");
    });
  await page.locator("#position").press("Home");
  await page.selectOption("#speed", "2");
  check(
    (await page.inputValue("#position")) === "0" &&
      (await page.getAttribute("#play", "aria-label")) === "Play",
    "Speed change resumed paused replay",
  );
  check(
    (await page.locator('#conversation [aria-current="step"]').count()) === 1,
    "Missing replay highlight",
  );
  check(
    !(await page.locator(".map [data-agent]").count()),
    "The user claim is not agent activity",
  );
  await page.locator("#position").press("ArrowRight");
  await page.locator("#node-claim").press("Enter");
  check(
    (await page.isVisible("#node-e1[data-agent]")) &&
      !(await page.locator("#node-claim[data-agent]").count()),
    "Selecting a card moved the agent away from its question",
  );
  await page.click("#dismiss");
  check(await page.isHidden("#compose"), "Replay must be read-only");
  await page.click("#end");
  check(await page.isVisible("#compose"), "End replay");
  check(
    !(await page.locator(".map [data-agent]").count()),
    "Agent still present after replay",
  );
  await page.locator("#node-claim").press("Enter");
  await page.click("#more");
  await page.click(".method-link");
  await page.locator("#methodology").waitFor();
  await page.click("#methodology .point[data-kind=Paper]");
  await page.click("#methodology > a");
  await page.locator("#node-claim").waitFor();
  check(
    (await page.isVisible("#detail")) &&
      (await page.isVisible("#node-claim[aria-pressed=true]")),
    "Lost investigation pin",
  );
  await page.click("#dismiss");
  if (await page.isHidden("#notes")) await page.click("#notes-toggle");
  const first = page.locator("#conversation article").first();
  const rail = () =>
    first.evaluate((el) => getComputedStyle(el, "::before").content);
  check((await rail()) === "none", "List should be the default");
  await page.click("#more");
  if (await page.isHidden("#log-style"))
    await page.click("#appearance summary");
  await page.selectOption("#log-style", "timeline");
  check((await rail()) !== "none", "Timeline missing");
  await page.reload();
  await page.waitForSelector("#node-e1");
  check(
    (await page.inputValue("#log-style")) === "timeline",
    "Remember log style",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.click("#example [data-layout=Constellation]");

  await page.waitForSelector(".map:not([data-moving])");
  const start = (await page.locator("#node-e1").boundingBox())!;
  const x = start.x + start.width / 2,
    y = start.y + start.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 70, y + 42);
  await page.mouse.up();
  const settled = await page
    .locator(".map")
    .evaluate((m) => m.hasAttribute("data-moving"));
  await page.waitForSelector(".map:not([data-moving])");
  await page.locator("#node-e1").press("Enter");
  const frames = await page.evaluate(async () => {
    document.getElementById("branches-toggle")!.click();
    const point = document.getElementById("node-e2")!;
    const frames = [];
    do {
      const style = getComputedStyle(point);
      frames.push([
        point.offsetLeft,
        point.offsetTop,
        new DOMMatrix(style.transform).a,
      ]);
      await new Promise(requestAnimationFrame);
    } while (point.closest(".map")!.hasAttribute("data-moving"));
    frames.push([point.offsetLeft, point.offsetTop, 1]);
    return frames;
  });
  check(settled, "Constellation snapped after release");
  check(
    frames.some(([, , scale]) => scale > 1) &&
      frames.every(
        ([x, y]) => x === frames.at(-1)![0] && y === frames.at(-1)![1],
      ),
    "New node should pop in place",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForSelector(".map:not([data-moving])");
  check(
    await page.evaluate(
      () =>
        document.querySelector(".zoom-tools")!.getBoundingClientRect().bottom <=
        document.querySelector("#minimap")!.getBoundingClientRect().top,
    ),
    "Zoom controls overlap the mobile minimap",
  );
  const usable = await page.evaluate(async () => {
    const claim = document.querySelector("#case-title")!;
    claim.textContent = claim.textContent.repeat(80);
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    return (
      !claim.closest(".graph-controls") &&
      document.querySelector(".map")!.clientHeight > 0
    );
  });
  check(usable, "Long claim collapsed the mobile constellation");
  await page.setViewportSize({ width: 1440, height: 900 });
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
  return "Workbench passed";
};
