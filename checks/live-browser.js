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
  await page.click("#more");
  await page.click(".method-link");
  await page.locator("#methodology").waitFor();
  if (!(await page.isVisible("#node-method-11")))
    throw Error("Missing live methodology");
  await page.click("#node-method-11");
  await page.evaluate(() =>
    window.pushEvent({ type: "claim", text: "Guadalajara" }),
  );
  if (
    !(await page.isVisible("#methodology #detail")) ||
    (await page.innerText("#detail-title")) !== "DnDScore"
  )
    throw Error("Live update replaced paper");
  await page.click("#methodology > a");
  await page.locator("#node-claim").waitFor();
  return page.evaluate(() => {
    const failures = [];
    const q = (s) => document.querySelector(s);
    const busy = () => q("#node-claim").getAttribute("aria-busy") === "true";
    if (busy()) failures.push("busy before start");
    window.pushEvent({ type: "start" });
    if (!busy()) failures.push("missing live signal");
    if (q("#position,.timeline")) failures.push("timeline still present");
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
    const entries = [...document.querySelectorAll("#conversation .entry")];
    if (
      q("#conversation time") ||
      q("#conversation").textContent.includes("00:00:00 UTC")
    )
      throw Error("log shows event timestamps");
    if (
      ![...document.querySelectorAll("#conversation .chip")].every(
        (b) =>
          /^\d+$/.test(b.textContent) &&
          b.title &&
          b.hasAttribute("aria-label"),
      )
    )
      throw Error("number-only log chips");
    const action = entries.findIndex((e) =>
      e.textContent.includes("Identify the event"),
    );
    if (
      !q("#notes-title").textContent.includes("Investigation log") ||
      action < 0 ||
      !entries[action].textContent.includes("Found a check") ||
      !entries[action + 1]?.textContent.includes("Trace references") ||
      !entries[action + 1]?.textContent.includes("Cited the clip") ||
      !entries[action + 1]?.querySelector("[data-node^=document-]")
    )
      throw Error("log should group intent, evidence and outcome in order");
    if (!q("path[data-relation=cites]")) failures.push("missing citation");
    if (q(".point[data-kind=Action],.point[data-kind=Search]"))
      throw Error("workflow on graph");
    q("#conversation [data-node=document-4]").click();
    if (
      q("#inspector").innerText.split("example.org").length !== 2 ||
      q("#inspector").innerText.includes("Trace references")
    )
      throw Error("document duplicates action or hostname");
    q("#dismiss").click();
    q("#conversation [data-node=decision-4]").click();
    if (
      q("#inspector").innerText.split("Trace references").length !== 2 ||
      !q("#inspector").innerText.includes("Cited the clip") ||
      q("#inspector .skill-tag")
    )
      throw Error("duplicate action");
    q("#dismiss").click();
    q("#conversation [data-node=decision-5]").focus();
    window.pushEvent({
      type: "report",
      needsRevision: true,
      report: {
        verdict: "Conflicting Evidence/Cherrypicking",
        summary: "The reports disagree about the airport.",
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
      failures.push("log focus");
    if (q("#report").open || !q("#open-report").hasAttribute("data-ready"))
      throw Error("signal completion without interrupting log readers");
    if (busy()) failures.push("busy after report");
    if (!q("#verification").textContent.includes("The reports disagree"))
      throw Error("missing saved summary");
    if (
      q(".case strong").textContent !== "Conflicting" ||
      !q("#report-summary").textContent.includes(
        "Conflicting Evidence/Cherrypicking",
      )
    )
      throw Error("short navbar verdict");
    if (
      !q("#node-claim .assessment") ||
      !q(".edge[data-target=fact-0][data-assessment=insufficient]") ||
      !q("#node-citation-0-0[data-assessment=insufficient]")
    )
      failures.push("missing assessment tags");
    if (
      !q("#report").textContent.includes("Origin unresolved") ||
      q("#report").textContent.includes("Needs review")
    )
      failures.push("report limits");
    if (
      q("#conversation [data-node=fact-0]")
        ?.closest(".entry")
        .textContent.includes("Airport")
    )
      throw Error("duplicated report");
    q("#open-report").click();
    if (q("#report-source a") || !q("#report-source [data-node=claim]"))
      throw Error("missing pasted source");
    q("#report-source [data-node=claim]").click();
    if (!q("#inspector").textContent.includes("Guadalajara"))
      throw Error("wrong source");
    q("#dismiss").click();
    if (
      !q("#report-summary .claim-text") ||
      !q("#report-summary")?.textContent.includes(
        "Conflicting Evidence/Cherrypicking",
      ) ||
      !q("#report-summary")?.textContent.includes("Origin unresolved")
    )
      throw Error("missing summary card");
    if (
      q("#story-next") ||
      q("#verification p:last-child").hidden ||
      q("#report .claim-text").hidden
    )
      throw Error("only full report");
    q("#verification button").click();
    if (
      q("#detail-title").textContent.includes("UTC") ||
      !q("#detail-title").textContent.includes("Finding")
    )
      throw Error("unclear finding header");
    if (!q("#report[open] #detail:not([hidden])"))
      failures.push("report drawer");
    if (q(".case").textContent.includes("Needs review"))
      failures.push("review flag");
    if (!q("#detail:popover-open")) failures.push("drawer above report");
    if (
      !q("#verification").textContent.includes("disputed") ||
      !q("#inspector").textContent.includes("disputed")
    )
      failures.push("status");
    if (!q("#related").hidden || q("#copy-id"))
      failures.push("inspector defaults");
    q("#connections").click();
    if (q("#related").hidden) failures.push("expand related");
    q("#inspector [data-node=citation-0-0]").click();
    if (!q("#inspector a").href.includes("#page=3:~:text="))
      failures.push("anchor");
    q("#dismiss").click();
    q("#dismiss-report").click();
    q("#node-claim").focus();
    window.pushEvent({
      type: "report",
      report: { verdict: "Supported", facts: [] },
    });
    if (!q("#report").open) throw Error("live report did not open");
    if (failures.length) throw Error(failures.join(", "));
    return "passed";
  });
};
