// Start in the airport case. Check real computed dimensions in both themes.
import type { Page } from "playwright-core";

export default async (page: Page) => {
  const url = page.url().split("#")[0];
  await page.click("#more");
  await page.click("#settings-toggle");
  await page.click("#key-privacy");
  if (!(await page.isVisible("#local-privacy")))
    throw Error("Missing local storage details on direct case load");
  await page.click("#close-privacy");
  await page.click("#close-settings");
  await page.goto(url);
  await page.waitForSelector("#home");
  if (
    !(await page.isVisible("#home h1 #symbol svg")) ||
    !(await page.isVisible("#home-footer a.byline")) ||
    (await page.isVisible("header h1"))
  )
    throw Error("Main screen needs centered branding");
  if ((await page.inputValue("#logo")) !== "Original")
    throw Error("Expected the original armillary logo by default");
  if (await page.locator("#saved").isVisible())
    throw Error("Saved cases still inline");
  if (
    (await page.isVisible("#library")) ||
    !(await page.isVisible("#home-library"))
  )
    throw Error(
      "Home should have only the composer shortcut to saved investigations",
    );
  const sky = page.locator("canvas.sky");
  if (!(await sky.isVisible())) throw Error("Missing home constellation");
  const frames = () =>
    sky.evaluate(async (canvas: HTMLCanvasElement) => {
      const image = canvas.toDataURL();
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      return image !== canvas.toDataURL();
    });
  const target = page.locator("#star-targets button").first();
  await target.waitFor();
  const rect = (await target.boundingBox())!;
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2;
  const brightness = () =>
    sky.evaluate(
      async (canvas: HTMLCanvasElement, { x, y }) => {
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const box = canvas.getBoundingClientRect();
        const scale = canvas.width / box.width;
        const pixels = canvas
          .getContext("2d")!
          .getImageData(
            (x - box.left - 6) * scale,
            (y - box.top - 6) * scale,
            12 * scale,
            12 * scale,
          ).data;
        return pixels.reduce((total, channel) => total + channel, 0);
      },
      { x, y },
    );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.mouse.move(0, 0);
  const idle = await brightness();
  await page.mouse.move(x, y + 30);
  if ((await brightness()) <= idle || (await page.isVisible("#star-tip")))
    throw Error("Nearby stars should brighten without opening a card");
  await page.mouse.move(0, 0);
  if ((await brightness()) !== idle)
    throw Error("Sky should return to its idle brightness");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.mouse.move(x, y + 30);
  if ((await brightness()) !== idle)
    throw Error("Reduced motion should keep stars still");
  await frames();
  if (await frames()) throw Error("Constellation ignores reduced motion");
  const rigel = page.getByRole("button", { name: "Rigel", exact: true });
  if (!(await rigel.isVisible())) throw Error("Missing Rigel");
  await rigel.hover();
  if (await rigel.evaluate((el) => getComputedStyle(el).cursor !== "pointer"))
    throw Error("Stars need the standard pointer");
  const info = page.locator("#star-tip");
  for (const text of [
    "Rigel",
    "Orion",
    "HIP 24436",
    "0.18",
    "β Ori",
    "860",
    "B8",
    "Blue supergiant",
    "Witch Head",
  ])
    if (!(await info.innerText()).includes(text))
      throw Error("Incorrect star data: " + text);
  const aligned = await info.evaluate((tip) => {
    const title = tip.querySelector("strong")!.getBoundingClientRect();
    const hip = tip.querySelector("small")!.getBoundingClientRect();
    return (
      Math.abs(title.y + title.height / 2 - hip.y - hip.height / 2) < 1 &&
      [...tip.querySelectorAll("dd sup")].every((ref) => {
        const row = ref.parentElement!.getBoundingClientRect();
        const marker = ref.getBoundingClientRect();
        return marker.top >= row.top - 1 && marker.bottom <= row.bottom;
      })
    );
  });
  if (!aligned) throw Error("Misaligned star heading or citations");
  const nasa = info.getByRole("link", { name: /NASA/ });
  await nasa.hover();
  if (
    !new URL((await nasa.getAttribute("href"))!).pathname.includes("witch-head")
  )
    throw Error("Wrong observation source");
  await page.mouse.move(0, 0);
  await info.waitFor({ state: "hidden" });
  await rigel.focus();
  await info.waitFor({ state: "visible" });
  await page.keyboard.press("Tab");
  if (!(await info.locator("a:focus").count()))
    throw Error("Cannot reach sources by keyboard");
  await page.keyboard.press("Escape");
  await info.waitFor({ state: "hidden" });
  for (const [width, height] of [
    [320, 640],
    [768, 850],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width, height });
    await frames();
    const blocked = await page
      .locator("#star-targets button")
      .evaluateAll((stars) =>
        stars
          .filter((star) => {
            const rect = star.getBoundingClientRect();
            return !document
              .elementFromPoint(
                rect.x + rect.width / 2,
                rect.y + rect.height / 2,
              )
              ?.closest("#star-targets");
          })
          .map((star) => star.ariaLabel),
      );
    if (blocked.length)
      throw Error("Hidden stars at " + width + ": " + blocked);
  }
  await page.setViewportSize({ width: 320, height: 850 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await frames();
  const belt = page.getByRole("button", { name: "Alnitak", exact: true });
  const box = (await belt.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  if (!(await info.innerText()).includes("Alnitak"))
    throw Error("Orion belt targets overlap");
  const card = (await info.boundingBox())!;
  if (
    card.width < 240 ||
    card.x < 0 ||
    card.x + card.width > 320 ||
    card.y < 0 ||
    card.y + card.height > 850
  )
    throw Error("Star card does not fit the phone");
  await page.mouse.move(0, 0);
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForFunction(
    () => matchMedia("(prefers-reduced-motion: no-preference)").matches,
  );
  await frames();
  if (await frames()) throw Error("Stars moved while idle");
  await page.click("#funding-button");
  await page.click("#connect-exa");
  await page.waitForSelector("#local-exa-key");
  await page.click("#key-back");
  if (
    !(await page
      .locator("#connect-exa")
      .evaluate((el) => el === document.activeElement))
  )
    throw Error("Lost search provider focus");
  await page.click("#close-settings");
  await page.click("#more");
  if (!(await page.locator("#menu-library").count()))
    throw Error("Missing saved investigations menu action");
  if (await page.isVisible("#menu-new-case"))
    throw Error("Redundant new investigation in home menu");
  const pendingList = Promise.withResolvers<void>();
  await page.route(
    "**/api/cases",
    async (route) => {
      await pendingList.promise;
      await route.continue();
    },
    { times: 1 },
  );
  await page
    .getByRole("button", { name: "Saved investigations", exact: true })
    .and(page.locator("#menu button"))
    .click();
  await page.waitForSelector("#saved[open] #import-case");
  const loading = await page.isVisible("#saved [role=status]");
  pendingList.resolve();
  if (!loading)
    throw Error("No loading status while fetching saved investigations");
  await page.waitForSelector("#saved [role=status]", { state: "hidden" });
  if (
    (await page.isVisible("#guest-history")) ||
    (await page.isVisible("#export-all"))
  )
    throw Error("Guest backup controls shown locally");
  await page.click("#close-saved");
  await page.click("#more");
  await page
    .locator("#notes-toggle")
    .evaluate((button) => (button.dataset.probe = "mounted"));
  await page.click("#show-tokens");
  await page.locator(".token-audit").waitFor();
  if (await page.locator("#tokens [data-probe]").count())
    throw Error("Control examples inherited runtime attributes");
  const logExample = page
    .locator("#tokens button.quiet[aria-expanded=false]")
    .first();
  await logExample.click();
  if (
    (await page.locator("#tokens button.quiet[aria-expanded=true]").count()) !==
    2
  )
    throw Error("Log examples must toggle independently");
  if (await page.locator(".token-audit li,.token-audit details").count())
    throw Error(await page.innerText(".token-audit"));
  await page.click("#tokens-back");
  await page.click("#home-library");
  await page.locator("#saved[open] #cases a").first().waitFor();
  if (await page.isVisible("#new-case"))
    throw Error("Redundant new investigation in home drawer");
  const deleteButton = page.locator("#cases .delete-case").first();
  const size = await deleteButton.evaluate(
    (button) => getComputedStyle(button).height,
  );
  if (
    size !==
    (await page
      .locator("#import-case")
      .evaluate((button) => getComputedStyle(button).height))
  )
    throw Error("Delete must use the same compact height as import");
  const drawer = (await page.locator("#saved").boundingBox())!;
  const trigger = (await page.locator("#home-library").boundingBox())!;
  const composer = (await page.locator("#submit-case").boundingBox())!;
  if (trigger.y < composer.y + composer.height)
    throw Error("Saved investigations must follow the composer");
  const width = await page.evaluate(() => innerWidth);
  if (Math.abs(drawer.x + drawer.width - width) > 1)
    throw Error("Saved investigations must be on the right");
  await page.mouse.click(drawer.x / 2, drawer.y + drawer.height / 2);
  await page.waitForSelector("#saved", { state: "hidden" });
  if (
    (await page.locator("#home input[type=number]").count()) ||
    (await page
      .locator(
        "#context-toggle svg,#attach svg,#settings :is(#provider,#search-provider) svg,#begin svg",
      )
      .count()) !== 5
  )
    throw Error("Expected five icon controls and no inline budget input");
  await page.click("#funding-button");
  await page.fill("#budget", "0.5");
  await page.click("#close-settings");
  await page.click("#funding-button");
  if ((await page.inputValue("#budget")) !== "0.5")
    throw Error("Inline budget lost");
  await page.fill("#budget", "");
  await page.click("#close-settings");
  await page.click("#claim");
  const ring = await page
    .locator("#submit-case")
    .evaluate((el) => getComputedStyle(el).outline);
  if (!ring.includes("2px") || !ring.includes("solid"))
    throw Error("Missing card focus outline");
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const centered = await page
      .locator("#home h1 a,#home h2,#home .tagline")
      .evaluateAll(
        (items) =>
          items.length === 3 &&
          items.every((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && Math.abs(r.left + r.right - innerWidth) < 2;
          }),
      );
    if (!centered) throw Error("Off-center branding at " + width);
    await page.click("#funding-button");
    if (
      await page
        .locator("#settings")
        .evaluate((el) => el.scrollWidth > el.clientWidth)
    )
      throw Error("Settings overflow at " + width);
    await page.click("#close-settings");
    const stretched = await page
      .locator("#submit-case .row button")
      .evaluateAll((buttons) =>
        buttons
          .filter((button) => {
            const style = getComputedStyle(button);
            const range = document.createRange();
            range.selectNodeContents(button);
            return (
              button.clientWidth -
                range.getBoundingClientRect().width -
                parseFloat(style.paddingLeft) -
                parseFloat(style.paddingRight) >
              1
            );
          })
          .map((b) => b.id),
      );
    if (stretched.length)
      throw Error("Buttons stretched past text: " + stretched);
    const heights = await page
      .locator("#context-toggle,#attach,#begin")
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    if (heights.length !== 3 || heights.some((h) => h !== 43))
      throw Error("Unequal control heights " + heights);
    if (
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      )
    )
      throw Error("Horizontal overflow");
  }
  await page.click("#home-library");
  await page.locator("#saved[open] #cases a svg circle").first().waitFor();
  await page.evaluate(() => {
    window.flights = 0;
    new MutationObserver((records) => {
      for (const { addedNodes } of records)
        for (const node of addedNodes)
          if (node instanceof Element && node.matches(".star-flight")) {
            window.flights++;
            const animation = node
              .getAnimations()
              .find((item) => item instanceof CSSAnimation);
            if (window.flights === 1)
              window.outbound = animation?.animationName;
            else
              window.reversed =
                animation?.animationName === window.outbound &&
                animation?.effect?.getTiming().direction === "reverse" &&
                !document.querySelector<HTMLElement>("#example")!.hidden;
          }
    }).observe(document.body, { childList: true });
  });
  await page.locator("#cases a").first().click();
  await page.waitForSelector("#node-claim");
  if ((await page.evaluate(() => window.flights)) !== 1)
    throw Error("Missing flight into the workbench");
  await page.locator(".star-flight").waitFor({ state: "detached" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const issues = [];
  await page.click("#open-report");
  const palette = await sky.evaluate((canvas: HTMLCanvasElement) => {
    const style = getComputedStyle(canvas);
    return ["--sky-cool", "--sky-warm"].every((key) =>
      style.getPropertyValue(key).trim(),
    );
  });
  if (!palette)
    throw Error("Missing sky colors when switching themes from a case");
  const chip = page.locator("#report .citation").first();
  if ((await chip.boundingBox())?.height !== 18)
    throw Error("Oversized citation");
  await chip.focus();
  if (!(await page.isVisible("#citation-preview h3")))
    throw Error("Missing full citation card");
  await page.keyboard.press("Escape");
  if (
    (await page.isVisible("#citation-preview")) ||
    !(await page.isVisible("#report[open]"))
  )
    throw Error("Escape should close only the citation preview");
  await chip.press("Enter");
  await page.locator("#detail-title").waitFor();
  if (!(await page.isVisible("#report[open]")))
    throw Error("Report disappeared");
  if (
    (await page
      .locator("#detail-title")
      .evaluate((el) => getComputedStyle(el).letterSpacing)) !== "normal"
  )
    issues.push("Body title uses display spacing");
  await page.click("#dismiss");
  if (!(await chip.evaluate((node) => document.activeElement === node)))
    throw Error("Dismissing a report reference lost its citation focus");
  await chip.press("Enter");
  await page.locator("#report #detail:popover-open [data-pin]").click();
  await page.locator("#report .pinned-card:popover-open").waitFor();
  await page.click("#dismiss-report");
  await page.locator(".pinned-card").waitFor({ state: "detached" });
  if (
    (await page.locator("#detail").count()) !== 1 ||
    (await page.locator("#citation-preview").count()) !== 1
  )
    throw Error(
      "Closing the report lost or duplicated the inspector or preview",
    );
  await page.click("#more");
  await page.click("#show-tokens");
  await page.locator("#tokens").waitFor();
  const audit = page.locator(".token-audit");
  if (await audit.locator("li,details").count())
    issues.push(await audit.innerText());
  await page
    .locator("#spent")
    .evaluate((button) => (button.style.fontFamily = "serif"));
  await audit.locator("button").click();
  if (!(await audit.innerText()).includes("#spent"))
    issues.push("Cost font drift missed");
  await page
    .locator("#spent")
    .evaluate((button) => button.style.removeProperty("font-family"));
  await audit.locator("button").click();
  if (issues.length) throw Error(issues.join(", "));
  for (const selector of [
    ".control.compact.primary",
    ".control.cost",
    ".control.danger",
    ".control.search-picker",
    ".text-action",
    ".control.report-link",
    "button.quiet",
    "button.close",
    ".graph-controls button",
    ".token-menu button",
    ".zoom-tools button",
    ".citation svg",
    ".token-log .journal-item",
    "select.control",
  ]) {
    if (!(await page.locator("#tokens " + selector).count()))
      throw Error("Missing example " + selector);
  }
  for (const type of "claim question search source passage observation assertion finding note lead report instruction correction message stop gap".split(
    " ",
  )) {
    const card = page
      .locator('#tokens .point[data-type="' + type + '"]')
      .first();
    await card.click();
    if (!(await page.isVisible("#tokens dialog[open] h3")))
      throw Error("No inspector for " + type);
    if (type === "source" && !(await page.isVisible("#tokens dialog table")))
      throw Error("Missing example table");
    await page.keyboard.press("Escape");
  }
  await page
    .locator("#tokens .point")
    .filter({ hasText: "Passenger notice" })
    .first()
    .click();
  if (!(await page.isVisible("#tokens dialog[open] .media-inspector summary")))
    throw Error("Missing notice transcription");
  await page.keyboard.press("Escape");
  const chipHeight = (await page
    .locator("#tokens .token-log .citation")
    .first()
    .boundingBox())!;
  if (chipHeight.height !== 18) throw Error("Timeline citation style mismatch");
  for (const layout of ["Constellation", "Pyramid"]) {
    await page.click(`#tokens [data-layout="${layout}"]`);
    if ((await page.getAttribute("#tokens .map", "data-view")) !== layout)
      throw Error("Gallery layout did not switch");
  }
  await page.click("#token-theme");
  if (!(await page.isVisible("#tokens .point[data-type=claim]")))
    throw Error("Theme lost examples");
  if (
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  )
    throw Error("Tokens overflow");
  await page.click("#tokens-back");
  await page.locator("#node-claim").waitFor();
  if (!(await page.locator("header h1 a[href='#start'] #symbol").count()))
    throw Error("Logo has no home link");
  await page.click("#more");
  await page.click("#menu-library");
  await page.waitForSelector("#saved[open]");
  if (!(await page.isVisible("#saved #new-case")))
    throw Error("New investigation missing from drawer");
  await page.click("#new-case");
  await page.waitForSelector("#home");
  await page.click("#home-library");
  await page.locator("#cases a").first().click();
  await page.waitForSelector("#node-claim");
  await page.click("#more");
  const fresh = page.locator("#menu > :first-child");
  if ((await fresh.innerText()).trim() !== "New investigation")
    throw Error("Missing first menu action");
  await fresh.click();
  await page.waitForSelector("#home");
  await page.locator("#menu").waitFor({ state: "hidden" });
  await page.click("#home-library");
  await page.locator("#cases a").first().click();
  await page.waitForSelector("#node-claim");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  if ((await page.evaluate(() => window.flights)) !== 1)
    throw Error("Flight ignores reduced motion");
  await page.click("#symbol");
  await page.waitForSelector("#home");
  if (!(await page.evaluate(() => window.reversed && window.flights === 2)))
    throw Error("Home must reverse the same flight over the case");
  await frames();
  if (await frames()) throw Error("Stars moved after return");
  return "Controls passed";
};
