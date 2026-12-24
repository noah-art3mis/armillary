import type { View } from "./workbench.ts";
import type { HomeSession } from "./home.ts";
export type Reference = {
  claim: string;
  label?: string;
  justification?: string;
  original_claim_url?: string;
  cached_original_claim_url?: string;
  fact_checking_article?: string;
  evidence?: Array<{
    id: string;
    relevant: boolean;
    stance: string;
    gold: boolean;
    date: string;
    text: string;
    url?: string;
  }>;
  questions?: Array<{
    question: string;
    answers?: Array<{
      answer: string;
      boolean_explanation?: string;
      answer_type?: string;
      source_medium?: string;
      source_url?: string;
      cached_source_url?: string;
    }>;
  }>;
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
