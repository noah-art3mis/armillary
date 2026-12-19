import { validatePrediction } from "./submission.js";
import { modes } from "./access.js";
import { z } from "zod";
import { readFileSync } from "node:fs";
const labels = {
  averitec: [
    "Supported",
    "Refuted",
    "Conflicting Evidence/Cherrypicking",
    "Not Enough Evidence",
  ],
  fever: ["SUPPORTS", "REFUTES", "NOT ENOUGH INFO"],
};
export function prepare(kind, row, i) {
  if (!labels[kind]?.includes(row.label) || !row.claim)
    throw Error("Invalid labelled record " + i);
  if (kind === "fever") {
    const groups = row.evidence
      .map((group) =>
        group
          .map(([, , page, line]) => [page, line])
          .filter(([page]) => page !== null),
      )
      .filter((g) => g.length);
    return {
      task: {
        claim: row.claim,
        id: "fever-" + row.id,
        before: null,
        country: null,
      },
      label: row.label,
      groups,
    };
  }
  const [d, m, y] = row.claim_date.split("-");
  const before = z.iso
    .date()
    .parse([y, m.padStart(2, "0"), d.padStart(2, "0")].join("-"));
  return {
    task: {
      id: "averitec-" + i,
      claim: row.claim,
      before,
      country: row.location_ISO_code,
    },
    label: row.label,
    questions: row.questions,
    justification: row.justification,
  };
}
const canonical = (url) =>
  url?.replace(
    /^https?:\/\/web\.archive\.org\/web\/[^/]+\/(https?:\/\/.*)$/,
    "$1",
  );
const norm = (s) => s?.trim().toLowerCase().replace(/\s+/g, " ");
function normalize(pred) {
  return pred.claim_id === undefined
    ? pred
    : { ...pred, id: "averitec-" + pred.claim_id, label: pred.pred_label };
}
export function compare(gold, pred) {
  const p = normalize(pred);
  const external = pred.claim_id !== undefined;
  if (
    !external &&
    !gold.groups &&
    (!gold.task.country || !p.country || !p.before || !p.claim)
  )
    throw Error("Missing benchmark scope");
  for (const key of ["country", "before", "claim"])
    if (key in p && p[key] !== gold.task[key])
      throw Error("Changed case scope");
  if (p.id !== gold.task.id) throw Error("Wrong case");
  const result = {
    mode: external
      ? "external"
      : gold.groups
        ? "snapshot"
        : modes.parse(p.mode),
    id: p.id,
    correct: p.label === gold.label,
  };
  if (!gold.groups && !external) validatePrediction(p);
  if (result.mode === "closed") {
    return { ...result, matches: null };
  }
  if (gold.groups)
    return {
      ...result,
      complete: gold.groups.length
        ? gold.groups.some((group) =>
            group.every(([page, line]) =>
              p.evidence.some(([a, b]) => a === page && b === line),
            ),
          )
        : null,
    };
  const matches = gold.questions.map((q) => {
    const pairs = q.answers.flatMap((a) =>
      p.evidence.map((e) => ({
        question: !!norm(e.question) && norm(q.question) === norm(e.question),
        answer: !!norm(e.answer) && norm(a.answer) === norm(e.answer),
        url:
          !!e.url &&
          [a.source_url, a.cached_source_url].some(
            (url) => canonical(url) === canonical(e.url),
          ),
      })),
    );
    return {
      question: pairs.some((r) => r.question),
      answer: pairs.some((r) => r.answer && r.url),
      url: pairs.some((r) => r.url),
      joint: pairs.some((r) => r.question && r.answer && r.url),
    };
  });
  return { ...result, matches };
}
if (import.meta.main) {
  const [kind, path, predictions] = process.argv.slice(2);
  const read = (file) => readFileSync(file, "utf8").trim();
  const rows =
    kind === "fever"
      ? read(path)
          .split("\n")
          .map((line) => JSON.parse(line))
      : JSON.parse(read(path));
  const cases = rows.map((row, i) => prepare(kind, row, i));
  if (!predictions) {
    for (const c of cases) console.log(JSON.stringify(c.task));
  } else {
    const map = new Map(cases.map((c) => [c.task.id, c]));
    const seen = new Set();
    const paired = new Map();
    const data = JSON.parse(read(predictions));
    for (const pred of data) {
      const p = normalize(pred);
      const gold = map.get(p.id);
      if (!gold) throw Error("Unknown case");
      const score = compare(gold, p);
      const key = score.mode + ":" + p.id;
      if (
        seen.has(key) ||
        (pred.claim !== undefined && gold.task.claim !== pred.claim)
      )
        throw Error("Invalid prediction " + p.id);
      seen.add(key);
      if (["open", "closed"].includes(score.mode)) {
        const pair = paired.get(p.id) ?? {};
        pair[score.mode] = score.correct;
        paired.set(p.id, pair);
      }
      console.log(
        JSON.stringify({
          ...score,
          metrics: p.metrics,
          prediction: p.label,
          expected: gold.label,
        }),
      );
    }
    const matched = [...paired.values()].filter(
      (p) => "open" in p && "closed" in p,
    );
    const count = (fn) => matched.filter(fn).length;
    console.error(
      JSON.stringify({
        predictions: seen.size,
        cases: cases.length,
        matched: matched.length,
        openCorrect: count((p) => p.open),
        closedCorrect: count((p) => p.closed),
        corrected: count((p) => p.open && !p.closed),
        regressed: count((p) => p.closed && !p.open),
      }),
    );
  }
}
