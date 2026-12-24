import { costPopover, costSummary } from "./costs.js";
import { $, node } from "./dom.js";
import { outcome } from "./report-content.js";
import { failureText } from "./transport.js";

export function caseStatus({ money, error }) {
  const costs = costPopover($("spent"), $("cost-details"));
  function update(data, snapshot, replay, budget, t) {
    const { verdict } = snapshot;
    const replaying = replay.source;
    const resumable = ["paused", "failed", "incomplete"].includes(data.status);
    $("example").hidden = $("case-status").hidden = $("spent").hidden = false;
    $("copy-link").hidden = !!data.readOnly;
    $("download").hidden = $("save").hidden = !!replaying;
    $("play").hidden = !replaying;
    $("replay").hidden = !!replaying || data.status === "running";
    $("end").hidden = !replaying;
    $("case-status").toggleAttribute("data-replaying", !!replaying);
    $("speed-field").hidden = $("position").hidden = !replaying;
    const state = replaying
      ? t("Replay") + " " + (replay.step + 1) + " / " + replay.length
      : outcome(data, snapshot);
    const interruption =
      data.status === "failed" &&
      (data.failure ? failureText(data.failure, t) : data.error);
    const statusHost =
      data.status === "done"
        ? $("case-summary")
        : document.querySelector("#case-status .case-heading");
    if ($("status").parentElement !== statusHost)
      statusHost.prepend($("status"));
    $("status").replaceChildren(
      node(
        data.status === "done" ? "strong" : "span",
        t(interruption || state),
      ),
      ...(data.readOnly && !replaying
        ? [node("small", t("Read-only archive"))]
        : []),
    );
    const billing = costSummary(
      replaying ?? data,
      budget,
      money,
      t,
      document.documentElement.lang,
    );
    costs.render(billing);
    $("spent").textContent =
      money(data.cost ?? 0) +
      (budget != null ? " / " + money(budget) : "") +
      (data.uncertain ? " · " + t("charge unconfirmed") : "");
    error(interruption ? "" : t(data.error));
    const running = data.status === "running";
    $("status").toggleAttribute("data-running", running);
    $("status").toggleAttribute("data-paused", data.status === "paused");
    $("run").hidden = data.readOnly || (!running && !resumable);
    $("run").textContent = running ? t("Pause") : t("Resume");
    $("change-budget").hidden =
      data.readOnly || !resumable || data.provider === "airport";
    $("open-report").hidden = false;
    $("open-report").textContent = verdict
      ? t("Open report")
      : t("Provisional report");
    $("compose").hidden =
      !!data.readOnly || (resumable && data.status !== "incomplete");
    $("case-title").textContent = $("case-title").title = data.title;
    $("status").dataset.verdict = data.status === "done" ? state : "";
    return billing;
  }
  return { update, hide: costs.hide };
}
