import type { Document, Investigation } from "../domain/events.ts";
import { originalLink } from "../projections/graph.ts";
import { register } from "../domain/investigation.ts";
export function registerSource(
  state: Investigation,
  parent: string,
  doc: Document,
  id: string,
) {
  const source = register(state, parent, doc, id);
  if (doc.key) source.original = originalLink(state.id, source.id);
  return source;
}
