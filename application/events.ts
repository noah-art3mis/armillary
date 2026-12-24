import type { Investigation, Document, EventInput } from "../domain/events.ts";
import { originalLink } from "../projections/graph.ts";
import { append as appendAt, register } from "../domain/investigation.ts";
export function append<T extends EventInput>(state: Investigation, event: T) {
  return appendAt(state, event, new Date().toISOString());
}

export function registerSource(
  state: Investigation,
  parent: string,
  doc: Document,
  id: string,
) {
  const source = register(state, parent, doc, id, new Date().toISOString());
  if (doc.key) source.original = originalLink(state.id, source.id);
  return source;
}
