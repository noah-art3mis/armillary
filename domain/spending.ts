import type { Investigation } from "./events.ts";
export function totalCost(state: Pick<Investigation, "events" | "modelCost">) {
  return (
    state.modelCost + state.events.reduce((sum, e) => sum + (e.cost ?? 0), 0)
  );
}
export function canSpend(state: Investigation, amount: number) {
  if (state.budget == null) return true;
  const cost = totalCost(state);
  return cost < state.budget && cost + amount <= state.budget;
}
