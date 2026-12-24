import { evidenceRings } from "./evidence.ts";
import type { LayoutCards, Size, Pins } from "./types.ts";
import { tree } from "./tree.ts";
import { columns, pyramid } from "./pyramid.ts";
import { spread } from "./constellation.ts";
import { routeConstellation } from "./routing.ts";
import { fit } from "./fit.ts";
// Each workbench keeps its last geometry across streamed updates. Text and
// status affect the layout only through the dimensions measured by the view.
export function createLayout() {
  let key: string | undefined, geometry: ReturnType<typeof arrange>;
  return (
    records: LayoutCards,
    view: string,
    sizes: Size[],
    width: number,
    height: number,
    placements: Pins = new Map(),
  ) => {
    const next = JSON.stringify([
      view,
      width,
      height,
      [...placements],
      sizes.map(({ id, width, height, boxWidth }) => {
        const { parent, thread, kind, inactive, tier, otherParents, detached } =
          records[id];
        return [
          id,
          width,
          height,
          boxWidth,
          parent,
          thread,
          kind,
          inactive,
          tier,
          otherParents,
          detached,
        ];
      }),
    ]);
    if (next !== key) {
      geometry = arrange(records, view, sizes, width, height, placements);
      key = next;
    }
    return geometry;
  };
}

export function arrange(
  records: LayoutCards,
  view: string,
  sizes: Size[],
  width: number,
  height: number,
  placements: Pins = new Map(),
) {
  const graph = tree(records, sizes);
  if (
    view === "Constellation" &&
    graph.root &&
    records[graph.root.id].tier === 0
  ) {
    const rings = evidenceRings(graph, records, placements);
    routeConstellation(graph,records);
    return { ...fit(graph, view, width, height, rings), rings };
  }
  if (view === "Pyramid") {
    if (graph.threaded) columns(graph);
    else pyramid(graph);
  } else spread(graph, view, placements, width < height);
  if (view === "Constellation") routeConstellation(graph);
  return { ...fit(graph, view, width, height), rings: [] };
}
