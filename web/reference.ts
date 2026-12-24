import type { View } from "./workbench.ts";
import type { HomeSession } from "./home.ts";
import type { z } from "zod";
import type {
  collectionReference,
  referenceQuestion,
} from "../bench/samples.ts";
export type Reference = Pick<
  z.infer<typeof collectionReference>,
  "claim" | "label" | "evidence"
> & {
  justification?: string | null;
  original_claim_url?: string | null;
  cached_original_claim_url?: string | null;
  fact_checking_article?: string | null;
  questions?: z.infer<typeof referenceQuestion>[];
};

import { datasets } from "./benchmarks.ts";
import { compareSample, sampleKey } from "./compare-sample.ts";
import { publicCollection } from "./public-benchmarks.ts";
export type Comparison = NonNullable<ReturnType<typeof comparison>>;
export function comparison(
  state: View,
  api: HomeSession["api"],
  hosted: boolean,
) {
  const key = sampleKey(state.sampleId);
  const dataset = datasets.find((item) => item.id === key?.dataset);
  if (state.status !== "done" || state.readOnly || !dataset) return;
  return {
    dataset,
    hosted,
    async load(signal: AbortSignal) {
      const result = await compareSample(state, async (name, id) =>
        hosted
          ? (await publicCollection(name, signal)).references.get(id)
          : api<Reference>("/api/" + name + "/" + id, undefined, "GET", signal),
      );
      if (!result) throw Error("Reference unavailable.");
      return result;
    },
  };
}
