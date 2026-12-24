import type { Page } from "playwright-core";

export default async (page: Page) => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(new URL("/#springfield", page.url()).href);
    await page.waitForSelector("#node-main");
    for (const view of ["Radial", "Constellation"]) {
      await page.click("[data-layout=" + view + "]");
      const [x, y, tx, ty, dx, dy] = await page.evaluate(() => {
        const center = (el: Element) => {
          const b = el.getBoundingClientRect();
          return [b.x + b.width / 2, b.y + b.height / 2];
        };
        const node = document.querySelector(".point[data-kind=Question]")!;
        const root = document.querySelector<HTMLElement>("#node-main")!;
        if (document.querySelector(".orbits")) throw Error("unexpected guides");
        const [cx, cy] = center(root),
          [x, y] = center(node);
        const distance = Math.hypot(x - cx, y - cy);
        const tx = x,
          ty = y + distance * 0.2;
        const scale = root.getBoundingClientRect().width / root.offsetWidth;
        return [x, y, tx, ty, (tx - cx) / scale, (ty - cy) / scale];
      });
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(tx, ty, { steps: 8 });
      await page.mouse.up();
      const crossings = await page.evaluate(() => {
        type Point = [number, number];
        const segs: [Point, Point, string | undefined][] = [],
          cross = [];
        const orient = ([x, y]: Point, [a, b]: Point, [i, j]: Point) =>
          (a - x) * (j - y) - (b - y) * (i - x);
        for (const path of document.querySelectorAll<SVGPathElement>(
          "path.edge",
        )) {
          const points = path
            .getAttribute("d")!
            .match(/-?[\d.]+(?:e[-+]?\d+)?/g)!
            .map(Number);
          for (let i = 2; i < points.length; i += 2) {
            const a: Point = [points[i - 2], points[i - 1]];
            const b: Point = [points[i], points[i + 1]];
            for (const [c, d, id] of segs)
              if (
                orient(a, b, c) * orient(a, b, d) < 0 &&
                orient(c, d, a) * orient(c, d, b) < 0
              )
                cross.push([id, path.dataset.target]);
            segs.push([a, b, path.dataset.target]);
          }
        }
        return cross;
      });
      if (crossings.length)
        throw Error(view + " drag crossed " + JSON.stringify(crossings));
      const [mx, my] = await page.evaluate(() => {
        const root = document.querySelector<HTMLElement>("#node-main")!;
        const a = root.getBoundingClientRect(),
          b = document
            .querySelector(".point[data-kind=Question]")!
            .getBoundingClientRect();
        const scale = a.width / root.offsetWidth;
        return [
          (b.x + b.width / 2 - a.x - a.width / 2) / scale,
          (b.y + b.height / 2 - a.y - a.height / 2) / scale,
        ];
      });
      if (Math.hypot(mx - dx, my - dy) > 3)
        throw Error(view + " drag shifted " + [mx, my, dx, dy]);
    }
  }
  return "drag passed";
};
