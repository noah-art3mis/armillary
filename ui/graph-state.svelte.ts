class GraphState {
  affected = $state.raw(new Set<string>());
  step = $state<string>();
  lost = $state(false);
  agent = $state<string>();
  busy = $state<boolean>();
  evidence = $state(false);
  expanded = $state(false);
  project!: (evidence: boolean) => void;
  toggleBranches!: () => void;
}
export const graphState = new GraphState();
