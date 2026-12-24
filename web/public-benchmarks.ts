import { parse } from "csv-parse/browser/esm/sync";
import {
  comparison,
  datedItem,
  datedCase,
  druid,
  multifc,
} from "../bench/samples.js";
import type { Sample } from "./benchmarks.ts";
import type { Reference } from "./reference.ts";

const releases = new Map([
  [
    "averitec",
    "chenxwh/AVeriTeC/resolve/2ca9dee23a2a6fa64c5bd918e0cd28ed0aa09031/data/dev.json",
  ],
  [
    "druid",
    "datasets/copenlu/druid/resolve/d3f49c237d7d99870f97df51ac52e4f5e16f5cb6/druid.tsv",
  ],
  [
    "multifc-dev",
    "datasets/pszemraj/multi_fc/resolve/210f476c07dd5f486a9a51311e193a51c1ff8aec/dev.csv",
  ],
]);
type Collection = { samples: Sample[]; references: Map<string, Reference> };
async function download(
  name: string,
  request: typeof fetch,
): Promise<Collection> {
  const path = releases.get(name);
  if (!path) throw Error("Dataset unavailable");
  const response = await request("https://huggingface.co/" + path, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) throw Error("Dataset unavailable");
  const samples: Sample[] = [],
    references = new Map<string, Reference>();
  if (name === "averitec") {
    const rows = await response.json();
    for (const [index, row] of rows.entries()) {
      samples.push({ ...datedItem(row, index), metadata: comparison(row) });
      references.set(String(index), row);
    }
  } else {
    const rows = parse(await response.text(), {
      columns: true,
      bom: true,
      skip_empty_lines: true,
      delimiter: name === "druid" ? "\t" : ",",
    });
    const claims = name === "druid" ? druid(rows) : multifc(rows, false);
    for (const [id, { metadata, ...ref }] of claims) {
      samples.push({
        ...datedCase(name + "-" + id, ref.claim, ref.date),
        metadata,
      });
      references.set(id, ref);
    }
  }
  if (!samples.length) throw Error("Dataset unavailable");
  return { samples, references };
}
export function publicBenchmarks(request = fetch) {
  const pending = new Map<string, Promise<Collection>>();
  return (name: string) => {
    let load = pending.get(name);
    if (!load) {
      load = download(name, request).catch(() => {
        pending.delete(name);
        throw Error("Dataset unavailable");
      });
      pending.set(name, load);
    }
    return load;
  };
}
export const publicCollection = publicBenchmarks();
