import { tree } from "./tree.js";
import { columns, pyramid } from "./pyramid.js";
import { spread } from "./constellation.js";
import { routeConstellation } from "./routing.js";
import { fit } from "./fit.js";
// Each workbench keeps its last geometry across streamed updates. Text and
// status affect the layout only through the dimensions measured by the view.
export function createLayout() {
  let key, geometry;
  return (records, view, sizes, width, height, placements = new Map()) => {
    const next = JSON.stringify([
      view,
      width,
      height,
      [...placements],
      sizes.map(({ id, width, height }) => {
        const { parent, thread, kind, inactive } = records[id];
        return [id, width, height, parent, thread, kind, inactive];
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
  records,
  view,
  sizes,
  width,
  height,
  placements = new Map(),
) {
  const graph = tree(records, sizes);
  if (view === "Pyramid") {
    if (graph.threaded) columns(graph);
    else pyramid(graph);
  } else spread(graph, view, placements, width < height);
  if (view === "Constellation") routeConstellation(graph);
  return fit(graph, view, width, height);
}
