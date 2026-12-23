import { originalLink } from "../projections/graph.js";
import { register } from "../domain/investigation.js";
export function registerSource(state, parent, doc, id) {
  const source = register(state, parent, doc, id);
  if (doc.key) source.original = originalLink(state.id, source.id);
  return source;
}
