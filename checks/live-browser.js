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
    q(".point").focus();
    window.pushEvent({ type: "web", text: "airport" });
    if (document.activeElement !== q(".point")) failures.push("graph focus");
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
    if (document.activeElement !== q("#conversation button"))
      failures.push("margin focus");
    q("#report button").click();
    if (
      !q("#report").textContent.includes("disputed") ||
      !q("#inspector").textContent.includes("disputed")
    )
      failures.push("status");
    q("#inspector button").click();
    if (!q("#inspector a").href.includes("#page=3:~:text="))
      failures.push("anchor");
    if (failures.length) throw Error(failures.join(", "));
    return "passed";
  });
}
