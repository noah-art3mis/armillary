import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { searchIndex } from "./search.ts";

export const taskSchema = z.object({
  id: z.string().regex(/^averitec-\d+$/),
  claim: z.string().refine((s) => !!s.trim()),
  before: z.iso.date(),
  country: z.string().regex(/^[A-Z]{2}$/),
});
export const modes = z.enum(["closed", "open"]);
export type Task = z.infer<typeof taskSchema>;
export function access(input: unknown, task: Task, path?: string) {
  const mode = modes.parse(input);
  if (mode === "closed") {
    if (path !== undefined) throw Error("Closed book takes no collection");
    return { mode };
  }
  if (!path) throw Error("Missing open-book collection");
  if (!path.endsWith(".sqlite"))
    return {
      mode,
      search: searchIndex(
        task,
        z.array(z.unknown()).parse(JSON.parse(readFileSync(path, "utf8"))),
      ),
    };
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const docs = db
      .prepare(
        "SELECT id,country,published,captured,url,text FROM documents WHERE country=? AND published<=captured AND captured<?",
      )
      .all(task.country, task.before);
    return { mode, search: searchIndex(task, docs) };
  } finally {
    db.close();
  }
}
