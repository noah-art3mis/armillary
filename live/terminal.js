import { stripVTControlCharacters } from "node:util";
import { routes } from "./decisions.js";
function clean(value) {
  return stripVTControlCharacters(String(value)).replace(
    /[\x00-\x09\x0b-\x1f\x7f-\x9f]/g,
    "",
  );
}
export function formatStep(event, color = false) {
  const { type, at, report } = event;
  const width = process.stdout.columns;
  const lines = [];
  let heading = {
    claim: "Claim",
    start: "Investigation started",
    working: "Checking sources",
    failed: "Investigation failed",
  }[type];
  if (type === "skill") {
    heading =
      event.decision[0].toUpperCase() +
      event.decision.slice(1) +
      " · " +
      event.thread;
    lines.push(event.reason);
    if (event.previous) lines.push("Previous finding · " + event.previous);
    lines.push(routes[event.event] ?? event.event);
    if (event.trigger !== "claim") lines.push(event.trigger);
  } else if (type === "web") {
    heading = event.search ? "Search" : "Open source";
    if (!event.text) heading = "Web activity";
    if (event.text) lines.push(event.text);
  } else if (report) {
    heading = report.verdict;
    lines.push(report.origin || "Origin unresolved");
    for (const fact of report.facts) {
      lines.push("\n" + fact.text);
      for (const citation of fact.citations) lines.push("↳ " + citation.url);
    }
  } else if (event.text) lines.push(event.text);
  const metrics = event.archive?.metrics;
  if (metrics)
    lines.push(
      "\n" +
        metrics.toolCalls +
        " tool calls · " +
        Math.round(metrics.elapsedMs / 1000) +
        " s",
    );
  const title = clean(
    [at?.slice(11, 19), heading ?? type].filter(Boolean).join("  "),
  );
  const header = color ? "\x1b[1;36m" + title + "\x1b[0m" : title;
  return [
    "",
    header,
    ...lines.flatMap((line) =>
      clean(line)
        .split("\n")
        .flatMap((s) => wrap(s, width)),
    ),
  ].join("\n");
}
function wrap(text, width) {
  if (!text) return [""];
  const lines = [];
  let row = "";
  for (const word of text.split(/ +/)) {
    if (row && row.length + word.length + 3 > width) {
      lines.push("  " + row);
      row = "";
    }
    row += row ? " " + word : word;
  }
  lines.push("  " + row);
  return lines;
}
