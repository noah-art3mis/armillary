export function totalCost(state) {
  return (
    state.modelCost + state.events.reduce((sum, e) => sum + (e.cost ?? 0), 0)
  );
}
export function canSpend(state, amount) {
  return (
    state.budget == null ||
    (state.cost < state.budget && state.cost + amount <= state.budget)
  );
}
