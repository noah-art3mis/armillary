async (page) => {
  await page.addInitScript(() => {
    window.EventSource = class {
      constructor() {
        window.pushEvent = (e) =>
          this.onmessage({
            data: JSON.stringify({ at: "2026-01-01T00:00:00Z", ...e }),
          });
      }
      close() {}
    };
  });
  await page.reload();
  return page.evaluate(() => {
    const failures = [];
    const q = (s) => document.querySelector(s);
    window.pushEvent({ type: "claim", text: "Guadalajara" });
    const busy = () => q("#node-claim").getAttribute("aria-busy") === "true";
    if (busy()) failures.push("busy before start");
    window.pushEvent({ type: "start" });
    if (!busy()) failures.push("missing live signal");
    const timeline = q("#position");
    timeline.value = "0";
    timeline.dispatchEvent(new Event("input"));
    if (busy()) failures.push("busy in history");
    q(".timeline button:last-child").click();
    if (!busy()) failures.push("lost live signal");
    q(".point").focus();
    window.pushEvent({ type: "web", text: "airport" });
    if (document.activeElement !== q(".point")) failures.push("graph focus");
    window.pushEvent({
      type: "skill",
      decision: "open",
      event: "submitted",
      thread: "flights",
      trigger: "claim",
      reason: "Identify the event",
      previous: null,
    });
    window.pushEvent({
      type: "skill",
      decision: "continue",
      event: "fact_check",
      thread: "flights",
      trigger: "https://example.org/check",
      reason: "Trace references",
      previous: "Found a check",
    });
    if (
      !q("#conversation").textContent.includes("Trace references") ||
      !q(".point .skill-tag")
    )
      failures.push("decision missing");
    window.pushEvent({
      type: "skill",
      decision: "open",
      event: "media",
      thread: "clip",
      trigger: "https://example.org/video",
      citedBy: "https://example.org/check",
      reason: "Inspect clip",
      previous: "Cited the clip",
    });
    if (!q("path[data-relation=cites]")) failures.push("missing citation");
    q("#conversation button").focus();
    window.pushEvent({
      type: "report",
      needsRevision: true,
      report: {
        verdict: "Unresolved",
        facts: [
          {
            text: "Airport",
            status: "disputed",
            challenge: "Check dates",
            citations: [
              { url: "https://example.org/log#page=3", quote: "Flights" },
            ],
          },
        ],
      },
    });
    if (document.activeElement.dataset.node !== "decision-5")
      failures.push("margin focus");
    if (busy()) failures.push("busy after report");
    if (
      !q("#report").textContent.includes("Origin unresolved") ||
      !q("#report").textContent.includes("Needs review")
    )
      failures.push("report limits");
    q("#verification button").click();
    if (
      !q("#verification").textContent.includes("disputed") ||
      !q("#inspector").textContent.includes("disputed")
    )
      failures.push("status");
    q("#inspector [data-node=citation-0-0]").click();
    if (!q("#inspector a").href.includes("#page=3:~:text="))
      failures.push("anchor");
    if (failures.length) throw Error(failures.join(", "));
    return "passed";
  });
};
