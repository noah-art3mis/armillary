// Run against the local prototype in a fresh browser.
import type { Page } from "playwright-core";

export default async (page: Page) => {
  const failures: string[] = [];
  const test = (condition: unknown, name: string) => {
    if (!condition) failures.push(name);
  };
  await page.goto(page.url().split("#")[0]);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  if (
    !(await page.locator(".point").evaluateAll((nodes) =>
      nodes.every((el) => {
        const style = getComputedStyle(el);
        return (
          style.borderLeftWidth === style.borderRightWidth &&
          style.borderLeftColor === style.borderRightColor
        );
      }),
    ))
  )
    throw Error("Uneven card borders");

  const aligned = async (id: string) =>
    page.locator("#" + id).evaluate(async (el) => {
      const panel = el.closest("#notes,#detail,dialog")!;
      await Promise.allSettled(panel.getAnimations().map((a) => a.finished));
      const box = panel.getBoundingClientRect(),
        b = el.getBoundingClientRect();
      return (
        b.width === b.height &&
        Math.abs(box.right - b.right - (b.top - box.top)) < 1
      );
    });
  if (!(await page.isVisible("#start")) || (await page.isVisible("#example")))
    throw Error("Missing empty graph");
  await page.click("#source-toggle");
  if (
    !(await page.isVisible("#source-dialog:modal")) ||
    !(await aligned("source-close"))
  )
    throw Error("Source dialog");
  const input = page.locator("#source-text");
  await input.fill("Article draft");
  await page.keyboard.press("Escape");
  await input.waitFor({ state: "hidden" });
  await page.click("#source-toggle");
  test((await input.inputValue()) === "Article draft", "reopen draft");
  await page.click("#source-form summary");
  await page.fill("#source-place", "Springfield");
  test(
    await page
      .locator("#source-date")
      .evaluate(
        (el) =>
          el.getBoundingClientRect().right <= innerWidth &&
          document.documentElement.scrollWidth === innerWidth,
      ),
    "time fields fit",
  );

  await page.click("#source-close");
  await page.click("#show-example");
  await page.waitForSelector("#node-main");
  await page.locator("#minimap circle[data-assessment]").first().waitFor();
  test(
    await page.locator("#minimap").evaluate((map) => {
      const dots = map.querySelectorAll(
        "circle[data-assessment]:not(.selected)",
      );
      return (
        new Set(Array.from(dots, (dot) => getComputedStyle(dot).fill)).size > 1
      );
    }),
    "Minimap distinguishes evidence assessments",
  );
  if (
    !(await page
      .locator("#minimap")
      .evaluate(
        (el) =>
          el.getBoundingClientRect().bottom <= innerHeight &&
          el.getBoundingClientRect().right > innerWidth * 0.9 &&
          el.getBoundingClientRect().bottom > innerHeight * 0.8,
      ))
  )
    throw Error("Minimap not anchored bottom right");
  if (
    !(await page
      .locator("#center-map")
      .evaluate(
        (b) =>
          b.getBoundingClientRect().bottom <=
          document.querySelector("#minimap")!.getBoundingClientRect().top,
      ))
  )
    throw Error("Recenter must sit above minimap");
  test(
    !(await page.isVisible("#node-main .pairs")),
    "hide connections on cards",
  );
  await page.click("#notes-toggle");
  await page.locator("#log-tab").press("ArrowRight");
  test(
    (await page.isVisible("#node-index")) &&
      (await page.locator("#nodes-tab:focus[aria-selected=true]").count()) ===
        1 &&
      !(await page.isVisible("#log-panel")),
    "keyboard selects the node index",
  );
  await page.keyboard.press("Home");
  test(
    (await page.isVisible("#log-panel")) &&
      (await page.locator("#log-tab:focus[aria-selected=true]").count()) ===
        1 &&
      !(await page.isVisible("#node-index")),
    "Home returns to the log",
  );
  await page.click("#nodes-tab");
  const nodeIndex = page.locator("#node-index");
  test(
    (await nodeIndex.locator("h4").count()) ===
      (await page
        .locator(".point")
        .evaluateAll((els) => new Set(els.map((el) => el.dataset.kind)).size)),
    "one heading per type",
  );
  test(
    (await nodeIndex.locator("button").count()) ===
      (await page.locator(".point").count()),
    "all nodes indexed",
  );
  await nodeIndex.locator("[data-node=lookup]").hover();
  test(await page.isVisible("#node-lookup.preview"), "highlight from index");
  await nodeIndex.locator("[data-node=lookup]").click();
  await page.click("#connections");
  test(
    (await page.innerText("#relationships")).includes("returns") &&
      (await page.locator("#relationships [data-node=police]").count()) === 1,
    "search lists its results",
  );
  await page.click("#relationships [data-node=police]");
  test(
    await page.isVisible("#node-police[aria-pressed=true]"),
    "follow predicate to its object",
  );
  await page.click("#dismiss");
  if (await page.isVisible("#notes-close")) await page.click("#notes-close");
  await page.locator("#notes").waitFor({ state: "hidden" });
  const toggle = page.locator("#notes-toggle"),
    notes = page.locator("#notes");
  const compact = await page.evaluate(
    () => matchMedia("(max-width: 959px)").matches,
  );
  if (!(await toggle.isVisible()) || (await notes.isVisible()))
    throw Error("Missing collapsed investigation log");
  await toggle.focus();
  await page.keyboard.press("Enter");
  if (
    compact &&
    !(await page
      .locator("#notes-close")
      .evaluate(
        (el) =>
          document.activeElement === el &&
          document.querySelector<HTMLElement>(".left")!.inert,
      ))
  )
    throw Error("Keyboard focus behind drawer");
  if (
    (await page.isVisible(".method-link")) ||
    !(await page.isVisible("#more svg"))
  )
    throw Error("Menu missing");
  if (!(await aligned("notes-close")))
    throw Error("Unequal close button insets");
  test(
    (await notes.isVisible()) &&
      (await toggle.getAttribute("aria-expanded")) === "true",
    "drawer opens",
  );
  test(
    await notes.evaluate(
      (el) =>
        el.getBoundingClientRect().right < innerWidth &&
        el.getBoundingClientRect().left > 0,
    ),
    "inset drawer",
  );
  test(
    (await page.locator("#conversation .entry").count()) <
      (await page.locator(".point").count()),
    "updates group related nodes",
  );
  await page.keyboard.press("Escape");
  test(
    await toggle.evaluate(
      (el) =>
        el === document.activeElement &&
        el.getAttribute("aria-expanded") === "false",
    ),
    "escape returns focus",
  );
  await notes.waitFor({ state: "hidden" });
  if (
    (await page.isVisible("#node-city time")) ||
    !(await page.innerText("#node-main .summary")).includes("Springfield")
  )
    throw Error("Keep context in claim and evidence details");
  if (
    !(await page.isVisible("#center-map")) ||
    !(await page.isVisible("#minimap"))
  )
    throw Error("Missing map controls");
  await page.evaluate(() =>
    document.querySelector<HTMLButtonElement>("#pan-mode")!.click(),
  );
  test(
    await page
      .locator(".graph-controls")
      .evaluate((el) => getComputedStyle(el).position === "sticky"),
    "Pan remains reachable",
  );
  await page.evaluate(() =>
    document.querySelector<HTMLButtonElement>("#pan-mode")!.click(),
  );
  for (const layout of ["Radial", "Constellation", "Pyramid"]) {
    await page.click("[data-layout=" + layout + "]");
    test(
      await page
        .locator(".map")
        .evaluate((el) => el.hasAttribute("data-moving")),
      "animated layout " + layout,
    );
    await page.waitForSelector(".map:not([data-moving])");
    const collisions = await page.locator(".map").evaluate((map) => {
      const bounds = map.getBoundingClientRect();
      const boxes = Array.from(
        map.querySelectorAll(".point,.point small"),
        (el) => ({
          id: el.closest(".point")!.id,
          r: el.getBoundingClientRect(),
        }),
      ).filter(({ r }) => r.width);
      return boxes
        .filter(
          ({ id, r }) =>
            r.left < bounds.left ||
            r.right > bounds.right ||
            r.bottom > bounds.bottom ||
            r.top < bounds.top ||
            boxes.some(
              (b) =>
                b.id !== id &&
                r.left < b.r.right &&
                r.right > b.r.left &&
                r.top < b.r.bottom &&
                r.bottom > b.r.top,
            ),
        )
        .map((b) => b.id);
    });
    if (layout === "Constellation") {
      const clear = await page
        .locator(".edge[data-target=police]")
        .evaluate((edge: SVGPathElement) => {
          const matrix = edge.getScreenCTM()!;
          const city = document.getElementById("node-city")!;
          const boxes = [city, city.querySelector("small")].map((el) =>
            el!.getBoundingClientRect(),
          );
          const length = edge.getTotalLength();
          for (let i = 0; i < length; i++) {
            const point = edge.getPointAtLength(i);
            const { x, y } = point.matrixTransform(matrix);
            if (
              boxes.some(
                (box) =>
                  x > box.left &&
                  x < box.right &&
                  y > box.top &&
                  y < box.bottom,
              )
            )
              return false;
          }
          return true;
        });
      test(clear, "Police connection clears City and its label");
    }
    if (collisions.length)
      throw Error(layout + " clipped or overlapping " + collisions);
    await page.click("#node-main");
    await page.keyboard.press("Escape");
    const city = page.locator("#node-city");
    await city.hover();
    test(!(await page.isVisible("#detail")), "hover delay");
    await page.waitForSelector("#detail", { timeout: 2500 });
    if (
      !(await page.locator("#detail").evaluate((el: HTMLElement) => el.inert))
    )
      throw Error(failures.concat("Preview must be inert").join(", "));
    test(
      (await page.innerText("#inspector")).includes(
        "Springfield spokesperson",
      ) && (await page.isVisible("#node-main[aria-pressed=true]")),
      "full preview preserves selection " + layout,
    );
    await city.click();
    await page.mouse.move(0, 0);
    test(
      (await page.isVisible("#detail")) &&
        (await page.isVisible("#node-city[aria-pressed=true]")),
      "pin " + layout,
    );
    await page.keyboard.press("Escape");
  }
  await page.click("#minimap", { position: { x: 8, y: 8 } });
  test(
    await page.locator(".plane").evaluate((el) => el.style.translate !== "0px"),
    "minimap navigation",
  );
  await page.click("#center-map");
  const fadesOnly = () =>
    page.evaluate(() =>
      document
        .querySelector(".plane")!
        .getAnimations({ subtree: true })
        .every(
          (animation) =>
            animation.effect instanceof KeyframeEffect &&
            animation.effect
              .getKeyframes()
              .every(
                (frame) =>
                  !(
                    "scale" in frame ||
                    "transform" in frame ||
                    "strokeDashoffset" in frame
                  ),
              ),
        ),
    );
  await page.click("#trace");
  test(await fadesOnly(), "static trace positions");
  await page.click("#skip");
  test(
    (await page.locator(".edge.lit").count()) ===
      (await page.locator(".edge").count()),
    "skip completes every connection",
  );
  await page.click("#trace");
  // A vertical SVG path has zero bounding-box width even when stroked.
  await page.waitForSelector(".edge.filling", { state: "attached" });
  test(
    await page
      .locator(".edge.filling")
      .first()
      .evaluate(
        (path: SVGPathElement) =>
          path.checkVisibility() &&
          path.getTotalLength() > 0 &&
          getComputedStyle(path).stroke !== "none",
      ),
    "the trace draws a visible connection",
  );
  test(
    (await page.locator(".edge.filling").count()) === 3,
    "trace starts at evidence",
  );
  await page.waitForSelector("#skip", { state: "hidden" });
  test(
    (await page.locator("#node-main[aria-pressed=true]").count()) === 1 &&
      (await page.locator(".edge.lit").count()) ===
        (await page.locator(".edge").count()),
    "trace ends at main claim",
  );
  test(await fadesOnly(), "static report");
  await page.reload();
  const detail = page.locator("#detail");
  const article = page.locator(".point").filter({ hasText: "Article" });
  const entry = page.locator("#conversation [data-node=article]");
  test(!(await detail.isVisible()), "no follow-up before selection");
  test(
    await page
      .locator(".point")
      .evaluateAll((nodes) =>
        nodes.every(
          (el) =>
            el.querySelector(".metadata")!.textContent ===
            el.querySelector("b")!.textContent + " " + el.dataset.kind,
        ),
      ),
    "card headings show ID and type",
  );
  test(
    (await page.isVisible("#open-report")) &&
      (await page.locator("p.entry").count()) > 0,

    "notes only in sidebar",
  );
  const map = (await page.locator(".map").boundingBox())!;
  const point = page.locator("#node-main");
  const before = (await point.boundingBox())!;
  await page.mouse.move(map.x + 12, map.y + 60);
  await page.mouse.down();
  await page.mouse.move(map.x + 65, map.y + 90);
  await page.mouse.up();
  const after = (await point.boundingBox())!;
  test(
    Math.round(after.x - before.x) === 53 &&
      Math.round(after.y - before.y) === 30,
    "pan canvas",
  );
  await point.click();
  test((await point.boundingBox())!.x === after.x, "selection preserves pan");
  await page.keyboard.press("Escape");
  await page.click("#node-dogs");
  await page.locator("#center-map").scrollIntoViewIfNeeded();
  test(
    await page.locator("#center-map").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
      );
    }),
    "recenter clear of popover",
  );
  await page.keyboard.press("Escape");
  await page.click("#center-map");
  test((await point.boundingBox())!.x === before.x, "recenter graph");
  await page.click("#node-dogs");
  test(await aligned("dismiss"), "detail close inset");
  await page.click("#connections");
  test(await aligned("close-relations"), "connections close inset");
  const info = await page.innerText("#relations");
  test(
    info.includes("Animal") && info.includes("Police") && info.includes("City"),
    "claim reasoning and meaning",
  );
  await page.keyboard.press("Escape");
  test(await detail.isVisible(), "retain selection on closing connections");
  await page.keyboard.press("Escape");
  await article.scrollIntoViewIfNeeded();
  const card = (await article.boundingBox())!;
  await page.mouse.move(card.x + card.width / 2, card.y + card.height / 2);
  await page.mouse.down();
  await page.mouse.move(card.x, card.y + card.height);
  await page.mouse.up();
  test(!(await detail.isVisible()), "drag does not select");
  await page.reload();
  await toggle.click();
  await entry.hover();
  test(
    await article.evaluate(
      (el) => getComputedStyle(el).outlineStyle !== "none",
    ),
    "preview sidebar node",
  );
  test(!(await detail.isVisible()), "preview leaves form closed");
  await entry.focus();
  await page.keyboard.press("Tab");
  test(
    await page
      .locator("#node-footage")
      .evaluate((el) => getComputedStyle(el).outlineStyle !== "none"),
    "keyboard preview overrides stationary pointer",
  );
  const box = (await entry.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height / 2);
  test(
    await article.evaluate((el) => el.classList.contains("preview")),
    "resume pointer preview within same note",
  );
  await entry.click();
  test(
    (await article.getAttribute("aria-pressed")) === "true" &&
      (await detail.isVisible()),
    "select sidebar node",
  );
  test(
    await article.evaluate(
      (el) =>
        el.getBoundingClientRect().top >= 0 &&
        el.getBoundingClientRect().bottom <= innerHeight,
    ),
    "selected sidebar node in view",
  );
  test(
    await page.locator("#inspector").evaluate((el) => {
      const map = document.querySelector(".map")!.getBoundingClientRect(),
        box = el.getBoundingClientRect();
      return (
        box.top >= Math.max(map.top, 0) &&
        box.bottom <= Math.min(map.bottom, innerHeight)
      );
    }),
    "floating detail over graph",
  );
  await page.locator(".map").click({ position: { x: 3, y: 3 } });
  test(!(await detail.isVisible()), "canvas dismisses detail");
  if (compact) await toggle.click();
  await entry.click();
  for (const id of ["police", "debate"]) {
    const node = page.locator("#node-" + id);
    await node.focus();
    test(
      await node.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
        );
      }),
      "focused node visible over popover " + id,
    );
  }
  await page.click("#more");
  await page.click("#appearance summary");
  await page.selectOption("#theme", "Antares");
  test((await page.locator("body.antares").count()) === 1, "menu appearance");
  await page.selectOption("#theme", "Polaris");
  await page.getByRole("link", { name: "Methodology" }).click();
  await page.locator("#methodology h1").waitFor();
  test(
    (await page.locator("#methodology h1").isVisible()) &&
      !(await article.isVisible()),
    "methodology page",
  );
  const method = page.locator("#methodology");
  test(!(await method.locator(":scope > p").count()), "methodology is a graph");
  const outline = method.locator("#method-outline");
  async function choose(name: string) {
    if (
      await outline.evaluate((node) =>
        node.matches("[popover]:not(:popover-open)"),
      )
    )
      await method.locator("#method-toggle").click();
    await outline.getByText(name, { exact: true }).click();
    test(
      (await outline.locator('[aria-current="true"]').innerText()) === name,
      "current topic",
    );
  }
  await choose("All topics");
  test(
    (await method.locator(".point[data-kind=Idea]").count()) > 0 &&
      (await method.locator(".point[data-kind=Dataset]").count()) > 0,
    "ideas and datasets",
  );
  await choose("Keeping facts in context");
  test(
    (await method.locator(".point").count()) === 3,
    "focus one idea with both linked papers",
  );
  await choose("What needs checking?");
  for (const layout of ["Constellation", "Pyramid"]) {
    await method.getByRole("button", { name: layout }).click();
    await method.locator(".map[data-view=" + layout + "]").waitFor();
    const paper = method.locator(".point").filter({ hasText: "DnDScore" });
    await paper.hover();
    test(await page.isVisible("#citation-preview h3"), "method paper preview");
    await paper.click();
    test(
      await method
        .locator(
          '#inspector a[href="https://aclanthology.org/2025.emnlp-main.1205/"]',
        )
        .isVisible(),
      "paper reference",
    );
    await method.locator("#connections").click();
    await page
      .locator("#relationships .chip")
      .filter({ hasText: "Keeping facts in context" })
      .click();
    test(
      (await method.locator("#detail-title").innerText()) ===
        "Keeping facts in context",
      "paper to idea",
    );
    await page.keyboard.press("Escape");
    test(!(await method.locator("#detail").isVisible()), "unpin method node");
  }
  await page.getByRole("link", { name: "Back to investigation" }).click();
  await detail.waitFor();
  test(await detail.isVisible(), "return to pinned card");
  await page.click("#open-report");
  await page.goBack();
  await page.locator("#methodology h1").waitFor();
  test(
    (await page.locator(":modal").count()) === 0,
    "history navigation closes report",
  );
  await page.getByRole("link", { name: "Back to investigation" }).click();
  await detail.waitFor();
  for (const name of ["Constellation", "Radial", "Pyramid"]) {
    const view = page.getByRole("button", { name, exact: true });
    await view.click();

    test(
      (await view.getAttribute("aria-pressed")) === "true" &&
        (await article.getAttribute("aria-pressed")) === "true",
      "preserve selection in " + name,
    );
  }
  await page.keyboard.press("Escape");
  test(!(await detail.isVisible()), "dismiss card");
  await article.click();

  if (!(await notes.isVisible())) await toggle.click();
  const chip = page.locator("#conversation button").first();
  await chip.focus();
  await page.keyboard.press("Enter");
  test(
    compact
      ? await page
          .locator("#node-debate")
          .evaluate((el) => el === document.activeElement)
      : await chip.evaluate((b) => b === document.activeElement),
    "margin chip focus",
  );
  test(
    !(await page.locator("#report").isVisible()),
    "full report initially closed",
  );
  await page.click("#open-report");
  test(
    await page.locator("#report:modal").isVisible(),
    "report opens as modal",
  );
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          window.copied = text;
        },
      },
    }),
  );
  test(await aligned("close-report"), "report close inset");
  await page.mouse.click(2, 2);
  test(!(await page.isVisible("#report[open]")), "backdrop closes report");
  await page.click("#open-report");
  await page.click("#dismiss-report");
  test(!(await page.isVisible("#report[open]")), "dismiss report");
  await page.click("#open-report");
  await page.click("#copy-report");
  test(
    await page.evaluate(
      () =>
        window.copied.includes("Baseless") &&
        window.copied.includes("Canton") &&
        !window.copied.includes("Copy report"),
    ),
    "copy the report without controls",
  );
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw Error("denied");
    };
  });
  await page.click("#copy-report");
  test(
    (await page.innerText("#copy-status")).includes("Couldn’t"),
    "copy failure",
  );
  await page.click("#verification button");
  const link = page.locator("#inspector a");
  const url = (await link.getAttribute("href"))!;
  await page.reload();
  await page.click("#node-footage");
  await page.click("#connections");
  await page.click("#relationships [data-node=article]");
  test(
    await page.isVisible("#node-article[aria-pressed=true]"),
    "follow search trigger",
  );
  await page.keyboard.press("Escape");
  await page.click("#node-city");
  test(
    url.includes("politifact.com") && (await link.getAttribute("href")) === url,
    "source after reload",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toggle.click();
  test(
    await notes.evaluate((el) => !el.getAnimations().length),
    "reduced motion drawer",
  );
  await page.click("#notes-close");
  await page.click("#trace");
  test(
    (await page.locator(".edge.lit").count()) ===
      (await page.locator(".edge").count()) && !(await page.isVisible("#skip")),
    "reduced motion",
  );
  const graph = async (selector: string): Promise<{ "@graph": unknown[] }> =>
    page
      .locator(selector)
      .evaluate(async (a: HTMLAnchorElement) => (await fetch(a.href)).json());
  test((await graph("#download"))["@graph"].length > 9, "export reasoning");
  await page.click("#more");
  await page.click("#new-case");
  await page.click("#source-toggle");
  await input.fill("");
  await page.evaluate(async () => {
    const dt = new DataTransfer();
    const blob = await new Promise<Blob>((resolve, reject) =>
      document.createElement("canvas").toBlob((value) => {
        if (value) resolve(value);
        else reject(Error("Canvas did not produce a blob"));
      }),
    );
    dt.items.add(new File([blob], "image.png", { type: "image/png" }));
    dt.setData("text/plain", "Post https://example.org/post");
    document.querySelector("#source-text")!.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await page.click("#source-close");
  await page.click("#source-toggle");
  await page.click("#add-source");
  await page.waitForSelector("#custom-source");
  test(!(await input.isVisible()), "collapse after add");
  test(
    !(await page.isVisible("#example")) &&
      (await page.isVisible("#more")) &&
      (await page.isVisible("#source-photos img")) &&
      (await page.getAttribute("#source-links a", "href")) ===
        "https://example.org/post",
    "separate source",
  );
  test(
    (await graph("#source-download"))["@graph"].length === 1,
    "export source only",
  );
  await page.click("#more");
  test(
    (await page.isVisible(".method-link")) &&
      !(await page.isVisible("#open-report")) &&
      !(await page.isVisible("#download")),
    "custom source menu",
  );
  await page.keyboard.press("Escape");
  await page.click("#more");
  await page.click("#new-case");
  await page.click("#source-toggle");
  await input.fill("Second source");
  await page.click("#add-source");
  await page.waitForSelector("#custom-source");
  await page.goBack();
  await page.waitForSelector("#start");
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        window.addEventListener("hashchange", () => resolve(), { once: true });
        history.back();
      }),
  );
  test(
    (await page.isVisible("#start")) &&
      !(await page.isVisible("#custom-source")),
    "history never substitutes a different source",
  );
  await page.click("#show-example");
  await article.waitFor();
  test(await article.isVisible(), "return to example");
  await page.goto(page.url().split("#")[0] + "#source/expired");
  await page.reload();
  if (
    (await page.isVisible("#start")) &&
    page.url().endsWith("#source/expired")
  )
    throw Error("Stale source URL blocks next submission");
  if (failures.length) throw Error(failures.join(", "));
  return "Browser checks passed";
};
