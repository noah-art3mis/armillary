import { register } from "../domain/investigation.js";
export function registerSource(state, parent, doc, id) {
  const source = register(state, parent, doc, id);
  if (doc.key)
    source.original = "/api/cases/" + state.id + "/original/" + source.id;
  return source;
}
