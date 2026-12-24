import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { importChecks } from "../adapters/sqlite/claim-checks.ts";
import { factck } from "../bench/samples.ts";

export function importFactck(path: string, tsv: string) {
  const rows = parse<Record<string, string>>(tsv, {
    columns: true,
    delimiter: "\t",
    bom: true,
    skip_empty_lines: true,
  });
  return importChecks(
    path,
    Array.from(factck(rows).values(), (item) => ({
      "@type": "ClaimReview",
      claimReviewed: item.claim,
      url: item.fact_checking_article,
      author: { name: item.metadata.checker },
      datePublished: item.metadata.published,
    })),
  );
}
if (import.meta.main) {
  const [source, output] = process.argv.slice(2);
  console.log({
    processed: importFactck(output, readFileSync(source, "utf8")),
  });
}
