import { z } from "zod";
const date = z.iso.date();
const scope = z.object({
  before: date,
  country: z.string().regex(/^[A-Z]{2}$/),
});
const document = z.object({
  id: z.string(),
  country: z.string(),
  published: date,
  captured: date,
  url: z.url({ protocol: /^https?$/ }),
  text: z.string(),
});
export type IndexedDocument = z.infer<typeof document>;
export function searchIndex(task: unknown, records: unknown[]) {
  const { before, country } = scope.parse(task);
  const eligible: IndexedDocument[] = [];
  const ids = new Set();
  for (const record of records) {
    const parsed = document.safeParse(record);
    if (!parsed.success) continue;
    const d = parsed.data;
    if (
      d.country !== country ||
      d.published > d.captured ||
      d.captured >= before
    )
      continue;
    const url = new URL(d.url);
    if (
      url.username ||
      url.password ||
      url.hostname.replace(/\.+$/, "") === "web.archive.org"
    )
      continue;
    if (ids.has(d.id)) throw Error("Duplicate document ID");
    ids.add(d.id);
    eligible.push(d);
  }
  return (query: string) =>
    eligible.filter((d) =>
      d.text.toLowerCase().includes(query.trim().toLowerCase()),
    );
}
