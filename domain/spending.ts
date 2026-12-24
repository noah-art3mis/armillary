import type { Investigation } from "./events.ts";
export function totalCost(state: Pick<Investigation, "events" | "modelCost">) {
  return (
    state.modelCost + state.events.reduce((sum, e) => sum + (e.cost ?? 0), 0)
  );
}
export function canSpend(
  state: Pick<Investigation, "budget" | "cost">,
  amount: number,
) {
  return (
    state.budget == null ||
    (state.cost < state.budget && state.cost + amount <= state.budget)
  );
}
