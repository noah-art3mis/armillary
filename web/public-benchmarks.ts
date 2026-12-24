import { z } from "zod";
import { referenceRow, type CsvRow } from "../bench/samples.ts";
import { parse } from "csv-parse/browser/esm/sync";
import {
  comparison,
  datedItem,
  datedCase,
  collections,
  factckRelease,
} from "../bench/samples.ts";
import type { Sample } from "./benchmarks.ts";
import type { Reference } from "./reference.ts";

const releases = new Map([
  ["factck", factckRelease],
  [
    "averitec",
    "https://huggingface.co/chenxwh/AVeriTeC/resolve/2ca9dee23a2a6fa64c5bd918e0cd28ed0aa09031/data/dev.json",
  ],
  [
    "druid",
    "https://huggingface.co/datasets/copenlu/druid/resolve/d3f49c237d7d99870f97df51ac52e4f5e16f5cb6/druid.tsv",
  ],
  [
    "multifc-dev",
    "https://huggingface.co/datasets/pszemraj/multi_fc/resolve/210f476c07dd5f486a9a51311e193a51c1ff8aec/dev.csv",
  ],
]);
type Collection = { samples: Sample[]; references: Map<string, Reference> };
async function download(
  name: string,
  request: typeof fetch,
  signal?: AbortSignal,
): Promise<Collection> {
  const path = releases.get(name);
  if (!path) throw Error("Dataset unavailable");
  const response = await request(path, {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) throw Error("Dataset unavailable");
  const samples: Sample[] = [],
    references = new Map<string, Reference>();
  if (name === "averitec") {
    const rows = z
      .array(
        referenceRow.extend({
          original_claim_url: z.string().nullish(),
          cached_original_claim_url: z.string().nullish(),
          fact_checking_article: z.string().nullish(),
        }),
      )
      .parse(await response.json());
    for (const [index, row] of rows.entries()) {
      samples.push({ ...datedItem(row, index), metadata: comparison(row) });
      references.set(String(index), row);
    }
  } else {
    const spec = collections.get(name);
    if (!spec) throw Error("Dataset unavailable");
    const rows = parse<CsvRow>(await response.text(), {
      columns: true,
      bom: true,
      skip_empty_lines: true,
      delimiter: spec.delimiter,
    });
    const claims = spec.read(rows);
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
  const cache = new Map<string, Promise<Collection>>();
  return (name: string, signal?: AbortSignal) => {
    const existing = cache.get(name);
    if (existing) return existing;
    const load = download(name, request, signal)
      .then((collection) => {
        cache.set(name, Promise.resolve(collection));
        return collection;
      })
      .catch(() => {
        if (cache.get(name) === load) cache.delete(name);
        throw Error("Dataset unavailable");
      });
    // A view can cancel its own in-flight request without interrupting other views.
    if (!signal) cache.set(name, load);
    return load;
  };
}
export const publicCollection = publicBenchmarks();
