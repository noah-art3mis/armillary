// Run against the local investigator in a fresh browser. No provider calls.
import type { Page } from "playwright-core";

export default async (page: Page) => {
  const check = (ok: unknown, message: string) => {
    if (!ok) throw Error(message);
  };
  const title = "North Bay Airport closed to all flights on 12 May.";
  const events = [
    { id: "claim", type: "claim", parent: undefined, title },
    {
      id: "q",
      type: "question",
      title: "Did all flights stop?",
      scopes: [
        {
          frame: "event",
          title: "Airport closure",
          roles: { time: "12 May" },
          missing: ["location"],
        },
        {
          frame: "event",
          title: "Passenger traffic",
          roles: {},
          missing: ["location"],
        },
      ],
    },
    {
      id: "s",
      type: "source",
      title: "Airport log",
      mime: "application/pdf",
      pages: ["NB24 departed at noon."],
      detail: "NB24 departed at noon.",
    },
    {
      id: "o",
      parent: "s",
      type: "observation",
      title: "Entry for NB24",
      quote: "NB24 departed at noon.",
    },
    {
      id: "a",
      parent: "o",
      type: "assertion",
      title: "A cargo flight left at noon",
      frame: "event",
      roles: {
        subject: "NB24",
        object: "Cargo",
        time: "noon",
        location: "North Bay",
      },
      missing: ["participants"],
      links: ["o"],
    },
    {
      id: "g",
      parent: "claim",
      type: "gap",
      title: "Missing operator",
      role: "participants",
      material: false,
      links: ["a"],
    },
    { id: "old", type: "gap", title: "Unclear departure time", links: ["a"] },
    {
      id: "f",
      type: "finding",
      title: "A flight left",
      relation: "contradicts",
      links: ["a"],
      checks: [
        {
          target: "q",
          scope: 1,
          role: "location",
          status: "immaterial",
          reason: "One airport only.",
        },
        {
          target: "a",
          role: "participants",
          status: "immaterial",
          reason: "Any operator counts.",
        },
      ],
      resolves: ["old"],
    },
    {
      id: "past",
      type: "finding",
      title: "Earlier finding",
      status: "outdated",
      links: ["a"],
    },
    {
      id: "v",
      type: "report",
      classification: "Refuted",
      title: "North Bay Airport was open",
      detail: "The log shows a departure [a].",
      links: ["f", "g"],
    },
  ].map((event) => ({ parent: "claim", ...event }));
  const state = {
    id: "airport-frames",
    title,
    status: "done",
    events,
    sampleId: "averitec-1",
  };
  await page.route("**/api/averitec/1", (route) =>
    route.fulfill({
      json: {
        claim: title,
        label: "Refuted",
        questions: [
          {
            question: "Flights?",
            answers: [
              {
                answer: "Yes",
                boolean_explanation: "Cargo departed.",
                answer_type: "Boolean",
                source_medium: "Report",
                cached_source_url: "https://example.org/record",
              },
            ],
          },
        ],
      },
    }),
  );
  await page.route("**/api/cases/airport-frames", (route) =>
    route.fulfill({ json: state }),
  );
  await page.goto(new URL("/#case=airport-frames", page.url()).href);
  await page.reload();
  await page.waitForSelector("#status strong");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const trigger = page.locator("#open-evidence");
  const layout = page.locator("#example [data-layout=Constellation]");
  const investigation = page.locator(".graph-controls #open-investigation");
  check(
    (await layout.isVisible()) && (await investigation.isVisible()),
    "Graph controls missing",
  );
  check(await trigger.isVisible(), "No evidence view");
  await trigger.click();
  await page.locator("#node-s").press("Enter");
  for (const id of ["f", "g"])
    check(
      (await page
        .locator('.edge.on-path[data-target="' + id + '"]')
        .count()) === 1,
      "Shared evidence path lost " + id,
    );
  await page.click("#dismiss");
  await page.locator("#node-s").hover();
  await page.click("#citation-preview [data-pin]");
  const pinned = page.locator(".pinned-card");
  await pinned.locator("summary").click();
  await investigation.evaluate((b: HTMLButtonElement) => b.click());
  check(
    await pinned
      .locator("details[open] summary")
      .evaluateAll((nodes) =>
        nodes.some((node) => node === document.activeElement),
      ),
    "Pinned page collapsed or lost focus on redraw",
  );
  await pinned.locator(".close").click();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    if (width === 390 && (await page.isVisible("#notes-close")))
      await page.locator("#notes-close").press("Enter");
    await trigger.press("Enter");
    check(
      (await trigger.getAttribute("aria-pressed")) === "true" &&
        !(await page.locator("dialog[open]").count()),
      "Evidence should use the existing graph",
    );
    const ids = ["v", "f", "a", "o", "s"];
    const levels = await page.locator(".map").evaluate((map, ids) => {
      const card = (id: string) =>
        map.querySelector<HTMLElement>("#node-" + id);
      return (
        ids.every(
          (id, i) =>
            card(id)?.matches(".point") &&
            (!i ||
              (card(id)!.offsetTop > card(ids[i - 1])!.offsetTop &&
                map.querySelector('.edge[data-target="' + id + '"]'))),
        ) &&
        card("g")?.offsetTop === card("f")!.offsetTop &&
        !card("old") &&
        !card("past") &&
        !card("q")
      );
    }, ids);
    check(levels, "Pyramid lost dependencies");
    check(
      (await page
        .locator('.edge[data-target="o"][data-assessment="contradicts"]')
        .count()) === 1,
      "Missing evidence path colour",
    );
    check(
      (await page.locator("#fill-o stop").count()) > 2,
      "Evidence should keep connection pulse gradients",
    );
    await page.locator("#node-f").press("Enter");
    await page.waitForSelector('#inspector[data-event="f"]');
    check(
      (await page.innerText("#inspector")).includes("Any operator counts."),
      "Missing interpretation of a qualifier",
    );
    check(
      (await page.innerText("#inspector")).includes("Passenger traffic"),
      "Missing scope of the location check",
    );
    const pinAction = page.locator("#detail [data-pin]");
    check(await pinAction.isVisible(), "Keyboard and touch need a pin action");
    await pinAction.press("Enter");
    const pinned = page.locator(".pinned-card");
    check(
      (await pinned.isVisible()) && !(await page.isVisible("#detail")),
      "Pin duplicated inspector",
    );
    check(
      await pinned.getByRole("button", { name: "Connections" }).isVisible(),
      "Lost connections",
    );
    await pinned.locator("[data-move]").press("Escape");
    await page.click("#view-knowledge");
    check(
      (await page.innerText("#knowledge-view")).includes("North Bay"),
      "Missing role values",
    );
    check(await page.isVisible("#browse-query"), "Browse needs search");
    const subject = page.locator('[data-category="Subjects"]');
    check(await subject.isVisible(), "Missing Subjects tab");
    await subject.click();
    check(
      (await page.innerText("#projection")).includes("NB24"),
      "Missing subject",
    );
    await page.click('[data-category="Objects"]');
    check(
      (await page.innerText("#projection")).includes("Cargo") &&
        !(await page.innerText("#projection")).includes("NB24"),
      "Object tab mixed roles",
    );
    const chip = page.locator("#projection [data-premise]").first();
    await chip.hover();
    check(
      await page.isVisible("#knowledge-view #citation-preview:popover-open"),
      "Missing Browse preview",
    );
    await chip.focus();
    await chip.press("Tab");
    check(
      await page
        .locator("#citation-preview [data-pin]")
        .evaluate((b) => b === document.activeElement),
      "Lost preview keyboard access",
    );
    await page.locator("#browse-query").focus();
    check(
      !(await page.isVisible("#citation-preview")),
      "Preview remained after blur",
    );
    await page.click('[data-category="Documents"]');
    check(
      (await page.innerText("#projection")).includes("Airport log") &&
        !(await page.isVisible('#projection [data-premise="a"]')),
      "Documents filter",
    );
    await page.fill("#browse-query", "unrelated");
    check(
      !(await page.locator("#projection [data-premise]").count()),
      "Search leaked unrelated items",
    );
    await page.fill("#browse-query", "North Bay");
    await page.click('[data-category="Events"]');
    await page.locator('[data-premise="a"]').first().click();
    check(
      (await page.innerText("#inspector")).includes("North Bay") &&
        (await page.getAttribute("#node-a", "aria-pressed")) === "true",
      "Knowledge link missed assertion",
    );
    await page.click("#dismiss");
    await page.locator("#node-o").press("Enter");
    check(
      (await page.innerText("#inspector")).includes("NB24 departed at noon."),
      "Missing observation",
    );
    await page.click("#dismiss");
    const initialWidth = (await layout.boundingBox())!.width;
    await layout.press("Enter");
    check(
      (await layout.boundingBox())!.width === initialWidth,
      "Layout button moved",
    );
    if (width === 390) {
      await page.setViewportSize({ width: 320, height: 844 });
      check(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "Graph controls overflow",
      );
      await page.setViewportSize({ width, height: 844 });
    }
    check(
      (await layout.getAttribute("aria-pressed")) === "true",
      "Layout selection missing",
    );
    check(
      (await page.isVisible("#node-o")) &&
        (await trigger.getAttribute("aria-pressed")) === "true",
      "Changing layout left Evidence",
    );
    await investigation.press("Enter");
    check(
      (await page.getAttribute(".map", "data-view")) === "Constellation",
      "Layout reset on view change",
    );
    await page.click("#example [data-layout=Pyramid]");
    check(
      (await layout.getAttribute("aria-pressed")) === "false" &&
        (await page.getAttribute(".map", "data-view")) === "Pyramid",
      "Toggle did not restore Pyramid",
    );
    check(
      (await page.isVisible("#node-q")) &&
        (await trigger.getAttribute("aria-pressed")) === "false",
      "Leaving Evidence should restore the investigation",
    );
  }
  await page.locator("#node-s").press("Enter");
  check(
    (await page.innerText("#inspector")).includes("Airport log"),
    "Missing source inspector",
  );
  await page.click("#dismiss");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.click("#open-report");
  await page.getByText("Compare with AVeriTeC").click();
  await page.getByText("Flights?").waitFor();
  const comparison = await page.innerText("#report");
  check(
    comparison.includes("Cargo departed.") &&
      comparison.includes("Boolean · Report") &&
      (await page
        .locator('#report a[href="https://example.org/record"]')
        .count()),
    "Reference lost explanation, metadata or archive",
  );
  check(
    await page.isVisible('#report .citation[data-node="a"]'),
    "Report lacks assertion",
  );
  check(
    await page.isVisible('#report .citation[data-node="s"]'),
    "Report lost underlying source",
  );
  await page.keyboard.press("Escape");
  await page.locator("#node-q").press("Enter");
  check(
    (await page.innerText("#inspector")).includes("Airport closure"),
    "Missing claim scope",
  );
  Object.assign(
    events.find((e) => e.id === "s")!,
    {
      mime: "image/png",
      pages: undefined,
      regions: [{ location: "Departure board", text: "NB24" }],
    },
  );
  await page.reload();
  await trigger.click();
  await page.locator("#node-s").hover();
  await page.click("#citation-preview [data-pin]");
  check(
    await pinned.locator("details[open]").isVisible(),
    "Pinned image region collapsed on first pin",
  );
  await page.route("**/api/cases/context-fixture", (route) =>
    route.fulfill({
      json: {
        id: "context-fixture",
        status: "done",
        title: "North Bay",
        events: [
          { id: "claim", type: "claim", title: "North Bay" },
          {
            id: "f",
            type: "finding",
            title:
              "North Bay cargo flights were exempt under the closure notice issued to incoming and outgoing airline operators. Additional conditions applied on Tuesdays and Wednesdays throughout the month. The airport confirmed that the same rule applied to evening flights on all routes.",
            relation: "context",
            parent: "claim",
          },
        ],
      },
    }),
  );
  await page.goto(new URL("/#case=context-fixture", page.url()).href);
  await page.reload();
  await page.locator("#node-f").press("Enter");
  const heading = await page.locator("#inspector small").first().innerText();
  check(
    heading === "#02 · Finding · Context",
    "Use the finding type and context qualifier in the inspector",
  );
  await page.click("#dismiss");
  if (await page.isHidden("#notes")) await page.click("#notes-toggle");
  const more = page.locator('#conversation [data-event="f"] .read-more');
  await more.waitFor();
  check(
    await more.evaluate((link) => {
      const range = document.createRange();
      const title = link.previousElementSibling!;
      if (
        Math.abs(
          title.getBoundingClientRect().height -
            5 * parseFloat(getComputedStyle(title).lineHeight),
        ) > 1
      )
        return false;
      range.selectNodeContents(title);
      const box = link.getBoundingClientRect();
      return !Array.from(range.getClientRects()).some(
        (line) =>
          line.top < box.bottom &&
          line.bottom > box.top &&
          line.right > box.left,
      );
    }),
    "Long clickable title overlaps Read more",
  );
  return "Evidence and knowledge passed";
};
