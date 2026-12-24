import { z } from "zod";
import { referenceRow } from "./averitec.ts";
import { claimDate } from "./samples.ts";
import { validatePrediction } from "./submission.ts";
import { modes } from "./access.ts";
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
const labelled = z.object({ label: z.string(), claim: z.string().min(1) });
const feverRow = labelled.extend({
  id: z.union([z.string(), z.number()]),
  evidence: z.array(
    z.array(
      z.tuple([
        z.unknown(),
        z.unknown(),
        z.string().nullable(),
        z.number().nullable(),
      ]),
    ),
  ),
});
const averitecRow = referenceRow.extend({
  label: z.string(),
  claim_date: z.string(),
  claim: z.string().min(1),
});
export function prepare(kind: string, input: unknown, i: number) {
  const record = labelled.safeParse(input);
  if (
    (kind !== "averitec" && kind !== "fever") ||
    !record.success ||
    !labels[kind].includes(record.data.label)
  )
    throw Error("Invalid labelled record " + i);
  if (kind === "fever") {
    const row = feverRow.parse(input);
    const groups = row.evidence
      .map((group) =>
        group
          .map(([, , page, line]): [string | null, number | null] => [
            page,
            line,
          ])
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
  const row = averitecRow.parse(input);
  const before = claimDate(row.claim_date);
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
const canonical = (url?: string | null) =>
  url?.replace(
    /^https?:\/\/web\.archive\.org\/web\/[^/]+\/(https?:\/\/.*)$/,
    "$1",
  );
const norm = (s?: string | null) =>
  s?.trim().toLowerCase().replace(/\s+/g, " ");
const rawPrediction = z.looseObject({
  claim_id: z.union([z.string(), z.number()]).optional(),
  id: z.string().optional(),
  before: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  claim: z.string().optional(),
  label: z.string().optional(),
  pred_label: z.string().optional(),
  mode: z.string().optional(),
  evidence: z.unknown().optional(),
  metrics: z.unknown().optional(),
});
function normalize(pred: z.infer<typeof rawPrediction>) {
  return pred.claim_id === undefined
    ? pred
    : { ...pred, id: "averitec-" + pred.claim_id, label: pred.pred_label };
}
export function compare(gold: ReturnType<typeof prepare>, input: unknown) {
  const pred = rawPrediction.parse(input);
  const p = normalize(pred);
  const external = pred.claim_id !== undefined;
  if (
    !external &&
    !gold.groups &&
    (!gold.task.country || !p.country || !p.before || !p.claim)
  )
    throw Error("Missing benchmark scope");
  for (const key of ["country", "before", "claim"] as const)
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
  if (gold.groups) {
    const evidence = gold.groups.length
      ? z
          .array(z.tuple([z.string().nullable(), z.number().nullable()]))
          .parse(p.evidence)
      : [];
    return {
      ...result,
      complete: gold.groups.length
        ? gold.groups.some((group) =>
            group.every(([page, line]) =>
              evidence.some(([a, b]) => a === page && b === line),
            ),
          )
        : null,
    };
  }
  if (!gold.questions) throw Error("Missing reference questions");
  const evidence = z
    .array(
      z.object({
        question: z.string().nullish(),
        answer: z.string().nullish(),
        url: z.string().nullish(),
      }),
    )
    .parse(p.evidence);
  const matches = gold.questions.map((q) => {
    const pairs = q.answers.flatMap((a) =>
      evidence.map((e) => ({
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
  const read = (file: string) => readFileSync(file, "utf8").trim();
  const rows =
    kind === "fever"
      ? read(path)
          .split("\n")
          .map((line): unknown => JSON.parse(line))
      : z.array(z.unknown()).parse(JSON.parse(read(path)));
  const cases = rows.map((row, i) => prepare(kind, row, i));
  if (!predictions) {
    for (const c of cases) console.log(JSON.stringify(c.task));
  } else {
    const map = new Map(cases.map((c) => [c.task.id, c]));
    const seen = new Set();
    type Pair = Partial<Record<"open" | "closed", boolean>>;
    const paired = new Map<string, Pair>();
    const data = z.array(rawPrediction).parse(JSON.parse(read(predictions)));
    for (const pred of data) {
      const p = normalize(pred);
      const gold = p.id === undefined ? undefined : map.get(p.id);
      if (!gold) throw Error("Unknown case");
      const score = compare(gold, p);
      const key = score.mode + ":" + p.id;
      if (
        seen.has(key) ||
        (pred.claim !== undefined && gold.task.claim !== pred.claim)
      )
        throw Error("Invalid prediction " + p.id);
      seen.add(key);
      if (
        p.id !== undefined &&
        (score.mode === "open" || score.mode === "closed")
      ) {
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
    const count = (fn: (p: Pair) => boolean | undefined) =>
      matched.filter(fn).length;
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
