import { deliverSnapshot, installStream } from "./page.ts";
import type { Page } from "playwright-core";
import { casePath, ids, claim, running, setup } from "./fixture.ts";

export default async function (page: Page) {
  const { check, data, finish } = await setup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(installStream);
  running(data);
  const rejection = {
    type: "execution" as const,
    title: "Rejected record",
    actor: "reader",
    parent: ids.claim,
    detail: "Missing source",
    at: data.updatedAt,
  };
  data.events.push({ ...rejection, id: ids.r1 });
  await page.fill("#claim", claim);
  await page.click("#begin");
  await page.locator(`#node-${ids.claim}`).waitFor();
  check(
    (await page.evaluate(() => window.streamUrl)) ===
      casePath + "/events?start=ticket%3F",
    "Missing start ticket",
  );
  // A slow return animation must not keep the investigator running.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const hold = await page.addStyleTag({
    content:
      ".star-flight.returning { animation-play-state: paused !important; }",
  });
  await page.click("#symbol");
  await page.locator(".star-flight.returning").waitFor({ state: "attached" });
  if (!(await page.evaluate(() => window.stream.closed)))
    throw Error("Investigation still connected during return home");
  const zoom = page.locator("#zoom-in");
  if (
    await zoom.evaluate((button) => {
      button.focus();
      return document.activeElement === button;
    })
  )
    throw Error("Outgoing case still accepts keyboard focus");
  await hold.evaluate((el) => {
    if (el instanceof Element) el.remove();
  });
  await page.locator("#home").waitFor();
  check(
    await page.evaluate(() =>
      document
        .querySelector(".star-flight.returning")
        ?.getAnimations()
        .some((a) => a.playState === "running"),
    ),
    "Home appears without a fade",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.fill("#claim", claim);
  await page.click("#begin");
  await page.locator(`#node-${ids.claim}`).waitFor();
  await page.setViewportSize({ width: 1440, height: 900 });
  if (await page.isVisible("#message")) await page.click("#notes-close");
  await page.click("#example [data-layout=Constellation]");

  await page.waitForSelector(".map:not([data-moving])");
  const point = await page.locator(`#node-${ids.cargo}`).elementHandle();
  const box = (await point.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2);
  await page.evaluate(deliverSnapshot, data);
  await page.mouse.move(box.x + box.width / 2 + 55, box.y + box.height / 2);
  check(await point.evaluate((p) => p.isConnected), "Stream interrupted drag");
  await page.mouse.up();
  await page.locator("#notes-toggle").click();
  await page.getByText("View errors", { exact: true }).click();
  await page.locator("#message").fill("Check bulletin");
  await page.route("**" + casePath, async (route) => {
    await page.evaluate(deliverSnapshot, {
      ...data,
      events: [...data.events, { ...rejection, id: ids.r2 }],
      status: "done",
      revision: 3,
    });
    await route.fulfill({ json: data });
  });
  await page.locator("#send").click();
  await page.waitForFunction(
    () => !document.querySelector<HTMLButtonElement>("#send")!.disabled,
  );
  check(
    (await page.locator("#status").innerText()).includes("Refuted"),
    "Stale POST rolled back terminal snapshot",
  );
  check(
    await page.isVisible('#conversation [data-event="' + ids.r2 + '"]'),
    "Stream update collapsed View errors",
  );
  return finish();
}
