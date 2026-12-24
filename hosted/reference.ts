import type { Snapshot } from "../projections/snapshot.ts";
type Row = {
  claim: string;
  label: string;
  justification: string;
  questions: unknown[];
  claim_date?: string;
  location_ISO_code?: string;
};
import { partition } from "../domain/history.ts";
export function reference(rows: Record<string, Row>, state: Snapshot) {
  const id = /^averitec-(\d+)$/.exec(state.sampleId!);
  if (!id || state.status !== "done") return;
  const item = rows[id[1]],
    actual = partition(state.events).verdict?.classification;
  if (!actual || !item || item.claim.trim() !== state.title) return;
  const { label, justification, questions, claim_date, location_ISO_code } =
    item;
  return {
    actual,
    label,
    justification,
    questions,
    claim_date,
    location_ISO_code,
  };
}
