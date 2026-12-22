async (page) => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await page.waitForSelector("#node-claim");
    for (const view of ["Radial", "Constellation"]) {
      await page.click("[data-layout=" + view + "]");
      const [cx, cy, x, y, tx, ty] = await page.evaluate(() => {
        const center = (el) => {
          const b = el.getBoundingClientRect();
          return [b.x + b.width / 2, b.y + b.height / 2];
        };
        const node = document.querySelector(".point[data-kind=Question]");
        const root = document.querySelector("#node-claim");
        const orbit = document.querySelector(".orbits circle:last-child");
        if (!orbit) throw Error("missing orbit");
        const [cx, cy] = center(root);
        return [
          cx,
          cy,
          ...center(node),
          cx + orbit.getBoundingClientRect().width / 2,
          cy,
        ];
      });
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(tx, ty, { steps: 8 });
      await page.mouse.up();
      const crossings = await page.evaluate(() => {
        const segs = [],
          cross = [];
        const orient = ([x, y], [a, b], [i, j]) =>
          (a - x) * (j - y) - (b - y) * (i - x);
        for (const path of document.querySelectorAll("path.edge")) {
          const points = path
            .getAttribute("d")
            .match(/-?[\d.]+(?:e[-+]?\d+)?/g)
            .map(Number);
          for (let i = 2; i < points.length; i += 2) {
            let a = points.slice(i - 2, i),
              b = points.slice(i, i + 2);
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
      const box = await page
        .locator(".point[data-kind=Question]")
        .boundingBox();
      const actual = await page.evaluate(() => {
        const orbit = document
          .querySelector(".orbits circle:last-child")
          .getBoundingClientRect();
        return orbit.x + orbit.width;
      });
      if (Math.abs(box.x + box.width / 2 - actual) > 2)
        throw Error(view + " node did not change levels");
    }
  }
  return "drag passed";
};
