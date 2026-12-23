// Run against the completed fictional airport case.
async (page) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await page.waitForSelector("#node-claim");
  const moving = "linearGradient[gradientTransform]";
  const expectMotion = async (active) => {
    await page.waitForFunction(
      ({ moving, active }) =>
        Boolean(document.querySelector(moving)) === active,
      { moving, active },
      { timeout: 2000 },
    );
  };
  await expectMotion(true);
  const tinted = await page.locator(".edge[data-assessment]").evaluateAll(
    (edges) =>
      edges.length &&
      edges.every((edge) => {
        const gradient = document.getElementById("fill-" + edge.dataset.target);
        const hue = getComputedStyle(edge).getPropertyValue("--assessment");
        const sample = document.createElement("span");
        sample.style.color = "color-mix(in srgb, " + hue + " 64%, white)";
        document.body.append(sample);
        const expected = getComputedStyle(sample).color;
        sample.remove();
        return (
          getComputedStyle(edge).stroke.includes(gradient.id) &&
          [...gradient.children].some(
            (stop) => getComputedStyle(stop).stopColor === expected,
          )
        );
      }),
  );
  if (!tinted) throw Error("Pulse must retain the relationship hue");
  await page.click("#more");
  await page.click("#appearance summary");
  const toggle = page.getByRole("checkbox", { name: "Animate connections" });
  await toggle.uncheck();
  await expectMotion(false);
  await toggle.check();
  await expectMotion(true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expectMotion(false);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expectMotion(true);
};
