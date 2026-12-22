async (page) => {
  await page.setViewportSize({ width: 1440, height: 900 });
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
    const box = await page.locator(".point[data-kind=Question]").boundingBox();
    const actual = await page.evaluate(() => {
      const orbit = document
        .querySelector(".orbits circle:last-child")
        .getBoundingClientRect();
      return orbit.x + orbit.width;
    });
    if (Math.abs(box.x + box.width / 2 - actual) > 2)
      throw Error(view + " node did not change levels");
  }
  return "drag passed";
};
