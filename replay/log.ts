import type { ReplayEvent } from "./archive.ts";
import type { ReplayRecord } from "./layout.ts";
import type { Translate } from "./step-text.ts";
import { scopeLines } from "./step-text.ts";
type LogChip = { id: string; code: string; title: string };

export type LogEntry = {
  heading?: string;
  scope?: string;
  chips: LogChip[];
  note?: string;
};

export function investigationLog(
  history: readonly ReplayEvent[],
  records: Record<string, ReplayRecord>,
  t: Translate,
) {
  const entries: LogEntry[] = [];
  const seen = new Set<string>();
  let active: LogEntry | undefined;
  let closing: LogEntry | null = null;
  let web = 0;
  function add(id: string, line: LogEntry) {
    if (seen.has(id)) return;
    seen.add(id);
    const { kindName, summary, code } = records[id];
    line.chips.push({ id, code, title: [kindName, summary].join(" · ") });
  }
  function entry() {
    const line: LogEntry = { chips: [] };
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
        active.heading = event.scope?.restatement ?? item.summary;
        if (event.scope) {
          active.scope = scopeLines(event.scope, t).slice(1).join("\n");
          add("claim", active);
        }
      }
      if (final) closing = active;
      for (const ref of item.links)
        if (ref.startsWith("document-") || ref.startsWith("thread-"))
          add(ref, active);
      add(id, active);
      if (item.note && !final && item.note !== event.reason)
        active.note = item.note;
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
