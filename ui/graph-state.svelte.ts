import type { Card } from "../prototype/graph.ts";
export function cardAssessment(card: Card) {
  return card.verdict ?? card.stance;
}
class GraphState {
  preview = $state.raw(new Set<string>());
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

export class GraphControls {
  reconnect?: () => void;
  // Wait until the replacement component and its sibling bindings are ready.
  attached = (node: HTMLElement) => {
    queueMicrotask(() => {
      if (node.isConnected) this.reconnect?.();
    });
  };
  layout = $state("Pyramid");
  tracing = $state(false);
  panning = $state(false);
  choose?: (view: string) => void;
  zoom?: (ratio: number) => void;
  center?: () => void;
  navigate?: (event: MouseEvent) => void;
}
export function workspaceDetail() {
  const panel = document.querySelector<HTMLElement>(
    "#example [data-workspace-detail]",
  );
  if (!panel) throw Error("Missing workspace inspector");
  return panel;
}
export const workbenchControls = new GraphControls();
