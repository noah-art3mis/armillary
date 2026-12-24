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

export type Comparison = Reference & { actual: string; label: string };
export function comparison(
  state: Pick<View, "sampleId" | "id" | "status" | "readOnly">,
  api: HomeSession["api"],
) {
  if (!state.sampleId || state.status !== "done" || state.readOnly) return;
  return () =>
    api<Comparison>(
      "/api/cases/" + encodeURIComponent(state.id) + "/reference",
    );
}
