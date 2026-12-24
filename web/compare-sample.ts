import type { Investigation } from "./workspace.ts";
import type { Reference } from "./reference.ts";
import { partition } from "../domain/history.ts";
import { publicCollection } from "./public-benchmarks.ts";

export function sampleKey(sampleId?: string) {
  const hit = /^(averitec|druid|multifc-dev)-([\w-]+)$/.exec(sampleId ?? "");
  return hit && { dataset: hit[1], id: hit[2] };
}
export async function compareSample(
  state: Investigation,
  lookup: (name: string, id: string) => Promise<Reference | undefined> = async (
    name,
    id,
  ) => (await publicCollection(name)).references.get(id),
) {
  const key = sampleKey(state.sampleId);
  if (!key || state.status !== "done" || state.readOnly) return;
  const actual = partition(state.events).verdict?.classification;
  if (!actual) return;
  const ref = await lookup(key.dataset, key.id);
  if (!ref || ref.claim.trim() !== state.title) return;
  return { ...ref, actual };
}
