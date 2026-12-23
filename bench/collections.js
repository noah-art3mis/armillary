import { z } from "zod";
import { parse } from "csv-parse/sync";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { homedir } from "node:os";
import { readFileSync, mkdirSync } from "node:fs";
import { datedCase } from "./averitec.js";

function optional(value) {
  const text = value?.trim();
  return text && text !== "-" && text !== "None" ? text : undefined;
}

function druid(rows) {
  const claims = new Map();
  for (const row of rows) {
    const id = row.claim_id;
    const item = claims.get(id) ?? {
      claim: row.claim,
      date: row.claim_date,
      metadata: { claimant: optional(row.claimant) },
      label: row.factcheck_verdict,
      fact_checking_article: row.claim_source,
      evidence: [],
    };
    if (
      item.claim !== row.claim ||
      item.date !== row.claim_date ||
      item.label !== row.factcheck_verdict
    )
      throw Error("Inconsistent claim " + id);
    const flag = (value) => {
      if (value !== "True" && value !== "False")
        throw Error("Missing DRUID annotation");
      return value === "True";
    };
    item.evidence.push({
      id: row.id,
      text: row.evidence,
      url: row.evidence_source,
      date: row.evidence_date,
      relevant: flag(row.relevant),
      gold: flag(row.is_gold),
      stance: row.evidence_stance,
    });
    claims.set(id, item);
  }
  for (const item of claims.values()) {
    const dates = item.evidence
      .map((e) => optional(e.date))
      .filter(Boolean)
      .sort();
    item.metadata = {
      ...item.metadata,
      passages: item.evidence.length,
      sources: new Set(
        item.evidence.map((e) => optional(e.url)).filter(Boolean),
      ).size,
      earliest: dates[0],
      latest: dates.at(-1),
    };
  }
  return claims;
}

const collections = {
  druid: { file: "druid.tsv", delimiter: "\t", read: druid },
};
function multifc(rows, test) {
  const claims = new Map();
  for (const row of rows) {
    if (!row.claim?.trim()) continue;
    if (claims.has(row.claimID)) throw Error("Duplicate claim");
    const date = z.iso.date().safeParse(row.climate);
    claims.set(row.claimID, {
      claim: row.claim,
      date: date.success ? date.data : undefined,
      label: test ? null : row.label,
      metadata: {
        publisher:
          URL.parse(row.claimURL)?.hostname.replace(/^www\./, "") || undefined,
        speaker: optional(row.speaker),
        checker: optional(row.checker),
        categories: optional(row.categories),
        published: optional(row["publish date"]),
      },
      ...(!test && {
        justification: row.reason,
        fact_checking_article: row.claimURL,
      }),
    });
  }
  return claims;
}
for (const split of ["dev", "train", "test"]) {
  collections["multifc-" + split] = {
    file: split + ".csv",
    delimiter: ",",
    read: (rows) => multifc(rows, split === "test"),
  };
}
function database(dir, readOnly) {
  return new DatabaseSync(join(dir, "benchmarks.sqlite"), { readOnly });
}
export function install(from, to, name) {
  const spec = collections[name];
  if (!Object.hasOwn(collections, name)) throw Error("Unknown dataset");
  const rows = parse(readFileSync(join(from, spec.file)), {
    columns: true,
    delimiter: spec.delimiter,
    bom: true,
    skip_empty_lines: true,
  });
  const claims = spec.read(rows);
  if (!claims.size) throw Error("No cases");
  mkdirSync(to, { recursive: true });
  const db = database(to, false);
  try {
    db.exec(
      "CREATE TABLE IF NOT EXISTS cases(dataset TEXT,id TEXT,blind TEXT,reference TEXT,PRIMARY KEY(dataset,id)); BEGIN",
    );
    db.prepare("DELETE FROM cases WHERE dataset=?").run(name);
    const save = db.prepare("INSERT INTO cases VALUES(?,?,?,?)");
    for (const [id, { metadata, ...ref }] of claims) {
      if (!id || !/^[\w-]+$/.test(id)) throw Error("Invalid case ID " + id);
      const item = datedCase(name + "-" + id, ref.claim, ref.date);
      save.run(
        name,
        id,
        JSON.stringify({ ...item, metadata }),
        JSON.stringify(ref),
      );
    }
    db.exec("COMMIT");
    return claims.size;
  } finally {
    db.close();
  }
}
export function benchmark(dir, name, id) {
  const db = database(dir, true);
  try {
    if (id) {
      const row = db
        .prepare("SELECT reference FROM cases WHERE dataset=? AND id=?")
        .get(name, id);
      return row ? JSON.parse(row.reference) : null;
    }
    const rows = db
      .prepare("SELECT blind FROM cases WHERE dataset=?")
      .all(name);
    if (!rows.length) throw Error("Missing collection");
    return rows.map((row) => JSON.parse(row.blind));
  } finally {
    db.close();
  }
}
if (import.meta.main) {
  const [from, to = join(homedir(), ".armillary")] = process.argv.slice(2);
  for (const name of Object.keys(collections))
    console.log(name, install(from, to, name));
}
