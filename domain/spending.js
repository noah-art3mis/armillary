export function totalCost(state) {
  return (
    state.modelCost + state.events.reduce((sum, e) => sum + (e.cost ?? 0), 0)
  );
}
export function canSpend(state, amount) {
  if (state.budget == null) return true;
  const cost = totalCost(state);
  return cost < state.budget && cost + amount <= state.budget;
}
