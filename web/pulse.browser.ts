// Run against the completed fictional airport case.
import type { Page } from "playwright-core";

export default async (page: Page) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await page.waitForSelector("#node-claim");
  const expectMotion = async (active: boolean) => {
    const animated = page.locator("linearGradient[gradientTransform]").first();
    await animated.waitFor({
      state: active ? "attached" : "detached",
      timeout: 2000,
    });
    const changed = await page.evaluate(async () => {
      const positions = () =>
        [...document.querySelectorAll("linearGradient")]
          .map((g) => g.getAttribute("gradientTransform"))
          .join("|");
      const before = positions();
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      return before !== positions();
    });
    if (changed !== active)
      throw Error(active ? "Frozen pulse" : "Motion while paused");
  };
  await expectMotion(true);
  const tinted = await page.locator(".edge[data-assessment]").evaluateAll(
    (edges) =>
      edges.length &&
      edges.every((edge) => {
        const gradient = document.getElementById(
          "fill-" + edge.dataset.target,
        )!;
        const hue = getComputedStyle(edge).getPropertyValue("--assessment");
        const sample = document.createElement("span");
        sample.style.color = hue;
        document.body.append(sample);
        const expected = getComputedStyle(sample).color;
        sample.remove();
        return (
          getComputedStyle(edge).stroke.includes(gradient.id) &&
          getComputedStyle(gradient.firstElementChild!).stopColor ===
            expected &&
          [...gradient.children].some((stop) => {
            const color = getComputedStyle(stop).stopColor;
            return color !== expected && color !== "rgb(255, 255, 255)";
          })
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
  return "Pulse passed";
};
