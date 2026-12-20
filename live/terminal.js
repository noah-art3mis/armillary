import { scopeLines } from "./reader.js";
import { reader, intention } from "./reader.js";
import { threadNames } from "./threads.js";
import { stripVTControlCharacters } from "node:util";
import { routes } from "./decisions.js";
function clean(value) {
  return stripVTControlCharacters(String(value)).replace(
    /[\x00-\x09\x0b-\x1f\x7f-\x9f]/g,
    "",
  );
}
export function formatStep(event, color = false, language) {
  const { type, at, report } = event;
  const locale = reader(report, language, event.text),
    { t } = locale;
  const width = process.stdout.columns;
  const lines = [];
  let heading = {
    claim: "Claim",
    start: "Investigation started",
    working: "Checking sources",
    failed: "Investigation failed",
  }[type];
  if (type === "skill") {
    heading = [
      t(event.decision).replace(/^./u, (c) => c.toUpperCase()),
      threadNames([event], locale).get(event.thread),
    ].join(" · ");
    if (event.scope) lines.push(...scopeLines(event.scope, t));
    const reason = intention(event, t);
    if (!heading.endsWith(reason)) lines.push(reason);
    if (event.previous)
      lines.push(t("Previous finding") + " · " + event.previous);
    if (routes[event.event]) lines.push(t(routes[event.event]));
    if (event.trigger !== "claim") lines.push(event.trigger);
  } else if (type === "web") {
    heading = event.search ? "Search" : "Open source";
    if (!event.text) heading = "Web activity";
    if (event.text) lines.push(event.text);
  } else if (report) {
    heading = report.verdict;
    if (report.headline) lines.push(report.headline);
    lines.push(report.origin || t("Origin unresolved"));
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
        " " +
        t("tool calls") +
        " · " +
        Math.round(metrics.elapsedMs / 1000) +
        " s",
    );
  const title = clean(
    [at?.slice(11, 19), t(heading ?? type)].filter(Boolean).join("  "),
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
