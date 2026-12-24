import { originalLink } from "../projections/graph.js";
import { append as appendAt, register } from "../domain/investigation.js";
export function append(state, event) {
  return appendAt(state, event, new Date().toISOString());
}

export function registerSource(state, parent, doc, id) {
  const source = register(state, parent, doc, id, new Date().toISOString());
  if (doc.key) source.original = originalLink(state.id, source.id);
  return source;
}
