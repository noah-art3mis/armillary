import { readFileSync } from "node:fs";
import { join } from "node:path";
export function gradeDocument({ mode, answer }, key, events) {
  const end = events.findIndex((e) => e.name === "submit" && !e.error);
  if (end < 0) throw Error("Missing completed submission");
  const trace = events.slice(0, end);
  const pages = new Map(),
    depth = new Map(),
    unreadable = new Set();
  let reads = 0,
    failed = 0,
    maxDepth = 0,
    gap = false;
  for (const { name, error, result } of trace) {
    if (error) {
      failed++;
      continue;
    }
    if (name !== "read_document" && name !== "follow_link") continue;
    reads++;
    if (pages.has(result.url)) continue;
    const d = result.parent ? depth.get(result.parent) + 1 : 0;
    depth.set(result.url, d);
    maxDepth = Math.max(maxDepth, d);
    if (!result.text) {
      unreadable.add(result.mime);
      gap = true;
    }
    pages.set(result.url, { ...result, afterGap: gap });
  }
  function identity(row) {
    return JSON.stringify([row.track, row.code, row.teacher]);
  }
  function matches(a, b) {
    return (
      a.term === b.term &&
      a.status === b.status &&
      JSON.stringify(a.rows.map(identity).sort()) ===
        JSON.stringify(b.rows.map(identity).sort())
    );
  }
  const aliases = new Map();
  for (const page of pages.values()) {
    for (const url of new Set([page.url, page.finalUrl])) {
      if (!aliases.has(url)) aliases.set(url, []);
      aliases.get(url).push(page);
    }
  }
  const byTrack = new Map();
  let retrieved = 0;
  for (const row of key.rows) {
    if (!byTrack.has(row.track))
      byTrack.set(row.track, {
        expected: 0,
        retrieved: 0,
        correct: 0,
        grounded: 0,
      });
    const group = byTrack.get(row.track);
    group.expected++;
    if (aliases.get(row.url)?.some((p) => p.text?.includes(row.quote))) {
      retrieved++;
      group.retrieved++;
    }
  }
  // Match evidence before counting unsupported answers, so order cannot hide a valid citation.
  const unmatched = [...key.rows];
  let grounded = 0,
    recovered = false;
  const unverified = [];
  for (const row of answer.rows) {
    const captures = aliases
      .get(row.url)
      ?.filter((p) => row.quote && p.text?.includes(row.quote));
    const i = unmatched.findIndex(
      (expected) =>
        identity(row) === identity(expected) &&
        row.locator === expected.locator &&
        row.quote?.includes(expected.quote) &&
        captures?.some((p) => aliases.get(expected.url)?.includes(p)),
    );
    if (i === -1) {
      unverified.push(row);
      continue;
    }
    const [matched] = unmatched.splice(i, 1);
    byTrack.get(row.track).correct++;
    grounded++;
    byTrack.get(row.track).grounded++;
    if (
      aliases.get(matched.url).find((p) => p.text?.includes(matched.quote))
        .afterGap
    )
      recovered = true;
  }
  for (const row of unverified) {
    const i = unmatched.findIndex(
      (expected) => identity(row) === identity(expected),
    );
    if (i !== -1) {
      unmatched.splice(i, 1);
      byTrack.get(row.track).correct++;
    }
  }
  const correct = key.rows.length - unmatched.length;
  const initial = trace.find((e) => e.name === "checkpoint" && !e.error)?.args;
  const exact = matches(answer, key);
  const probe = (source, target) =>
    pages.get(source)?.links.some((l) => l.url === target) ?? null;
  const probes = Object.fromEntries(
    Object.entries(key.probes ?? {}).map(([name, { source, target }]) => [
      name,
      probe(source, target),
    ]),
  );
  return {
    mode,
    retrieved,
    byTrack: Object.fromEntries(byTrack),
    term: key.term === answer.term,
    status: key.status === answer.status,
    exact,
    correct,
    expected: key.rows.length,
    extra: answer.rows.length - correct,
    grounded,
    revised: initial ? !matches(initial, answer) : null,
    corrected: initial ? !matches(initial, key) && exact : null,
    searches: trace.filter((e) => e.name === "search").length,
    reads,
    uniqueReads: pages.size,
    failed,
    maxDepth,
    unreadable: [...unreadable],
    recovered,
    probes,
  };
}

if (import.meta.main) {
  const [dir, path] = process.argv.slice(2);
  const read = (name) => readFileSync(join(dir, name), "utf8");
  const { mode, answer } = JSON.parse(read("submission.json"));
  if (mode === "live" && !path) throw Error("Supply a dated live key");
  const key = JSON.parse(
    readFileSync(
      path ?? new URL("./schedule/key.json", import.meta.url),
      "utf8",
    ),
  );
  const events = read("trace.jsonl")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  console.log(
    JSON.stringify(gradeDocument({ mode, answer }, key, events), null, 2),
  );
}
