import { z } from "zod";
import { parse } from "csv-parse/sync";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { homedir } from "node:os";
import { readFileSync, mkdirSync } from "node:fs";
import {
  datedCase,
  druid,
  multifc,
  collectionReference,
  type CsvRow,
  type DatasetCase,
} from "./samples.ts";
type Reference = z.infer<typeof collectionReference>;

const storedCase = z.object({
  id: z.string(),
  claim: z.string(),
  date: z.string().optional(),
  endPublishedDate: z.string().optional(),
  metadata: z.record(z.string(), z.union([z.string(), z.number()])),
});

const collections: Record<
  string,
  {
    file: string;
    delimiter: string;
    read(rows: CsvRow[]): Map<string, DatasetCase>;
  }
> = {
  druid: { file: "druid.tsv", delimiter: "\t", read: druid },
};
for (const split of ["dev", "train", "test"]) {
  collections["multifc-" + split] = {
    file: split + ".csv",
    delimiter: ",",
    read: (rows) => multifc(rows, split === "test"),
  };
}
function database(dir: string, readOnly: boolean) {
  return new DatabaseSync(join(dir, "benchmarks.sqlite"), { readOnly });
}
export function install(from: string, to: string, name: string) {
  const spec = collections[name];
  if (!Object.hasOwn(collections, name)) throw Error("Unknown dataset");
  const rows = parse<CsvRow>(readFileSync(join(from, spec.file)), {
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
type BlindCase = z.infer<typeof storedCase>;
export function benchmark(
  dir: string,
  name: string,
  id: string,
): Reference | null;
export function benchmark(dir: string, name: string): BlindCase[];
export function benchmark(
  dir: string,
  name: string,
  id?: string,
): Reference | BlindCase[] | null;
export function benchmark(dir: string, name: string, id?: string) {
  const db = database(dir, true);
  try {
    if (id) {
      const row = db
        .prepare("SELECT reference FROM cases WHERE dataset=? AND id=?")
        .get(name, id);
      if (!row) return null;
      if (typeof row.reference !== "string") throw Error("Invalid reference");
      return collectionReference.parse(JSON.parse(row.reference));
    }
    const rows = db
      .prepare("SELECT blind FROM cases WHERE dataset=?")
      .all(name);
    if (!rows.length) throw Error("Missing collection");
    return rows.map((row) => {
      if (typeof row.blind !== "string") throw Error("Invalid case");
      return storedCase.parse(JSON.parse(row.blind));
    });
  } finally {
    db.close();
  }
}
if (import.meta.main) {
  const [from, to = join(homedir(), ".armillary")] = process.argv.slice(2);
  for (const name of Object.keys(collections))
    console.log(name, install(from, to, name));
}
