import { scopeLines } from "./reader.js";
export function investigationLog(history, records, chip, t) {
  const entries = [],
    seen = new Set();
  let active,
    closing,
    web = 0;
  function add(id, line) {
    if (seen.has(id)) return;
    seen.add(id);
    const item = records[id],
      link = chip(id);
    link.title = [item.kindName, item.summary].join(" · ");
    link.setAttribute("aria-label", item.code + " " + link.title);
    link.textContent = item.code;
    line.querySelector("span").append(link);
  }
  function entry() {
    const line = document.createElement("article");
    line.className = "entry";
    line.append(document.createElement("span"));
    entries.push(line);
    return line;
  }
  for (const [index, event] of history.entries()) {
    if (event.type === "skill") {
      const id = "decision-" + index,
        item = records[id];
      const final = ["draft", "ready", "finish"].includes(event.event);
      if (!final) closing = null;
      active = closing ?? entry();
      if (!closing) {
        const heading = document.createElement("strong");
        heading.textContent = event.scope
          ? event.scope.restatement
          : item.summary;
        const time = document.createElement("time");
        time.textContent = item.date;
        active.prepend(time, heading);
        if (event.scope) {
          const scope = document.createElement("p");
          scope.textContent = scopeLines(event.scope, t).slice(1).join("\n");
          scope.className = "claim-scope";
          active.querySelector("span").before(scope);
          add("claim", active);
        }
      }
      if (final) closing = active;
      for (const ref of item.links)
        if (ref.startsWith("document-") || ref.startsWith("thread-"))
          add(ref, active);
      add(id, active);
      if (item.note && !final && item.note !== event.reason) {
        const result = document.createElement("p");
        result.textContent = item.note;
        active.append(result);
      }
    } else if (event.type === "web") add("web-" + web++, active ?? entry());
  }
  for (const id of Object.keys(records)) {
    if (id.startsWith("fact-") || id.startsWith("citation-")) {
      closing ??= entry();
      add(id, closing);
    }
  }
  return entries;
}
