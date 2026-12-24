import type { Page } from "playwright-core";

export default async (page: Page) => {
  const errors: string[] = [];
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(new URL("/#springfield", page.url()).href);
  await page.locator("#node-main").waitFor();
  const check = (condition: unknown, msg: string) => {
    if (!condition) errors.push(msg);
  };
  check(
    await page.evaluate(() => {
      const q = (s: string) => document.querySelector<HTMLElement>(s),
        status = q("#open-report")!.getBoundingClientRect();
      return (
        Math.abs(status.x + status.width / 2 - innerWidth / 2) < 1 &&
        q("#report-title")?.textContent.includes("Springfield") &&
        q("#node-main .assessment")?.textContent === "Refuted" &&
        !q(".graph-controls .claim-text") &&
        !q("header h2") &&
        [...document.querySelectorAll("#menu :is(button,a,summary)")].every(
          (el) => el.querySelector("svg"),
        )
      );
    }),
    "centered report entry, claim and verdict, and menu icons",
  );
  check(
    await page.evaluate(() => {
      const map = document.querySelector(".map")!,
        plane = map.querySelector<HTMLElement>(".plane")!,
        header = document.querySelector("header")!;
      const size = header.offsetHeight,
        initial = Number(plane.style.scale),
        r = map.getBoundingClientRect();
      const wheel = new WheelEvent("wheel", {
        clientX: r.x + 100,
        clientY: r.y + 60,
        deltaY: -100,
        ctrlKey: true,
        cancelable: true,
        bubbles: true,
      });
      map.dispatchEvent(wheel);
      const wheelScale = Number(plane.style.scale);
      const gesture = (type: string, distance: number) => {
        const touches = [0, distance].map(
          (dx, i) =>
            new Touch({
              identifier: i,
              target: map,
              clientX: r.x + 50 + dx,
              clientY: r.y + 80,
            }),
        );
        map.dispatchEvent(new TouchEvent(type, { touches, cancelable: true }));
      };
      gesture("touchstart", 40);
      gesture("touchmove", 80);
      map.dispatchEvent(new TouchEvent("touchend"));
      const pinch = Number(plane.style.scale);
      document.querySelector<HTMLButtonElement>("#center-map")!.click();
      return (
        wheel.defaultPrevented &&
        wheelScale > initial &&
        pinch > wheelScale &&
        header.offsetHeight === size &&
        Number(plane.style.scale) === initial
      );
    }),
    "wheel and pinch zoom the graph only",
  );
  const log = await page.locator("#conversation").textContent();
  check(
    !/· (draft|ready|finish|Seguir link 10)/.test(log ?? ""),
    "human action names",
  );
  await page.click("#open-report");
  check(
    (await page.locator("#report p:visible").count()) > 1 &&
      (await page.locator("#verification [data-node]:visible").count()) > 1,
    "full findings",
  );
  await page.click("#dismiss-report");
  const node = page.locator("#node-main");
  const before = (await node.boundingBox())!;
  await page.mouse.move(before.x + 8, before.y + 8);
  await page.mouse.down();
  await page.mouse.move(before.x + 43, before.y + 29, { steps: 4 });
  await page.waitForTimeout(100);
  await page.mouse.up();
  await page.waitForTimeout(100);
  const after = (await node.boundingBox())!;
  check(
    Math.abs(before.x - after.x) < 1 && Math.abs(before.y - after.y) < 1,
    "reduced motion drag settles",
  );
  await page.mouse.move(0, 0);
  await page.locator("#node-main").hover();
  await page.locator("#detail[inert]").waitFor();
  check(await page.isVisible("#detail[inert]"), "node hover shows preview");
  await page.mouse.move(0, 0);
  check(
    !(await page.isVisible("#detail:not([hidden])")),
    "leave closes preview",
  );
  check(
    await node.evaluate((el) => {
      const box = el.getBoundingClientRect(),
        tag = el.querySelector(".assessment")!.getBoundingClientRect();
      return tag.x > box.x + box.width / 2 && tag.y < box.y + box.height / 2;
    }),
    "top right assessment",
  );
  await page.locator("#node-main").click();
  await page.locator("#connections").click();
  check(
    await page
      .locator("#detail")
      .evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
    "card grows to fit connections",
  );
  await page.locator("#close-relations").click();
  await page.locator("#dismiss").click();
  if (!(await page.isVisible("#notes"))) await page.click("#notes-toggle");
  await page.click("#nodes-tab");
  const heading = page
    .locator("#node-index h4")
    .filter({ hasText: /Search|Busca/ })
    .first();
  await heading.hover();
  check(
    (await page.locator(".point.preview").count()) ===
      (await page.locator(".point[data-kind=Search]").count()),
    "highlight every search",
  );
  await page.mouse.move(0, 0);
  check(
    !(await page.locator(".point.preview").count()),
    "clear type highlight",
  );
  await page.focus("#nodes-tab");
  await page.keyboard.press("ArrowLeft");
  check(
    (await page.isVisible("#conversation")) &&
      !(await page.isVisible("#node-index")),
    "Return to log",
  );
  await page.keyboard.press("ArrowRight");
  check(
    (await page.isVisible("#node-index")) &&
      !(await page.isVisible("#conversation")),
    "Return to nodes",
  );
  await page.click("#notes-close");
  check(
    (await page.locator(".point").count()) ===
      (await page.locator("#node-index .chip").count()),
    "all nodes present by default",
  );
  for (const width of [1360, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const mode of ["Constellation", "Radial", "Pyramid"]) {
      await page.locator("[data-layout=" + mode + "]").click();
      check(
        !(await page.locator(".map[data-moving]").count()),
        "reduced motion",
      );
      const result = await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        );
        const q = (s: string) => document.querySelector<HTMLElement>(s),
          bounds = q(".map")!.getBoundingClientRect();
        const boxes = Array.from(
          document.querySelectorAll(".point,.point small"),
        )
          .map((el) => ({
            id: el.closest(".point")!.id,
            b: el.getBoundingClientRect(),
          }))
          .filter((x) => x.b.width);
        const problems = boxes.filter(
          ({ id, b }) =>
            b.left < bounds.left - 1 ||
            b.right > bounds.right + 1 ||
            b.top < bounds.top - 1 ||
            b.bottom > bounds.bottom + 1 ||
            boxes.some(
              (o) =>
                o.id !== id &&
                b.left < o.b.right &&
                b.right > o.b.left &&
                b.top < o.b.bottom &&
                b.bottom > o.b.top,
            ),
        );
        let obstructions = 0;
        for (const edge of document.querySelectorAll<SVGPathElement>(".edge")) {
          const matrix = edge.getScreenCTM()!,
            length = edge.getTotalLength();
          const ends = [0, length].map((d) =>
            edge.getPointAtLength(d).matrixTransform(matrix),
          );
          const obstacles = boxes.filter(
            ({ id }) =>
              !ends.some((p) => {
                const r = document.getElementById(id)!.getBoundingClientRect();
                return (
                  p.x >= r.left &&
                  p.x <= r.right &&
                  p.y >= r.top &&
                  p.y <= r.bottom
                );
              }),
          );
          for (let i = 0; i < length; i += 2) {
            const p = edge.getPointAtLength(i).matrixTransform(matrix);
            if (
              obstacles.some(
                ({ b }) =>
                  p.x > b.left &&
                  p.x < b.right &&
                  p.y > b.top &&
                  p.y < b.bottom,
              )
            ) {
              obstructions++;
              break;
            }
          }
        }
        return [
          problems.length,
          document.documentElement.scrollWidth <= innerWidth,
          Math.abs(
            q("#open-report")!.getBoundingClientRect().left +
              q("#open-report")!.offsetWidth / 2 -
              innerWidth / 2,
          ) < 2,
          obstructions,
        ];
      });
      check(
        !result[0] && result[1] && result[2] && result[3] === 0,
        width + " " + mode + " " + result,
      );
    }
  }
  if (errors.length) throw Error(errors.join(", "));
  return "passed";
};
