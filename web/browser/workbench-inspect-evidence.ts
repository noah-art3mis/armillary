import type { Page } from "playwright-core";
import { check } from "./page.ts";
export async function inspectEvidence(page: Page) {
  const sheet = page.locator("#notes");
  const nodesTab = sheet.getByRole("tab", { name: "Nodes" });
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
        "Verdict|Claim|Question|Finding|Assertion|Observation|Source|Leads",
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
}
