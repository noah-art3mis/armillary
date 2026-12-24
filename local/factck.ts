import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { importChecks } from "../adapters/sqlite/claim-checks.ts";

// The release's Author field contains malformed URLs, not publisher names.
const publishers = new Map([
  ["aosfatos.org", "Aos Fatos"],
  ["apublica.org", "Truco (Agência Pública)"],
  ["piaui.folha.uol.com.br", "Agência Lupa"],
]);

export function importFactck(path: string, tsv: string) {
  const rows = parse<Record<string, string>>(tsv, {
    columns: true,
    delimiter: "\t",
    bom: true,
    skip_empty_lines: true,
  });
  return importChecks(
    path,
    rows
      .filter((row) => row.claimReviewed.trim())
      .map((row) => ({
        "@type": "ClaimReview",
        claimReviewed: row.claimReviewed,
        url: row.URL,
        author: { name: publishers.get(new URL(row.URL).hostname) },
        datePublished: row.datePublished.split(" ")[0],
      })),
  );
}
if (import.meta.main) {
  const [source, output] = process.argv.slice(2);
  console.log({
    processed: importFactck(output, readFileSync(source, "utf8")),
  });
}
