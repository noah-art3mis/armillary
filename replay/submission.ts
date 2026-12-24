import { z } from "zod";
import type { Archive } from "./archive.ts";
import type { Translate } from "./step-text.ts";
import { url } from "./report.ts";
const kinds = {
  text: "Pasted text",
  url: "Web page",
  image: "Image",
  video: "Video",
  audio: "Audio",
  document: "Document",
};
export const submittedSource = z
  .strictObject({
    kind: z.enum(Object.keys(kinds) as (keyof typeof kinds)[]),
    url: url.optional(),
    archiveUrl: url.optional(),
  })
  .refine(
    (s) => s.kind === "text" || s.url || s.archiveUrl,
    "Provide the submitted URL or an archived copy",
  );
export function sourceRow(
  data: Archive | null,
  claim: string,
  chip: (id: string) => HTMLButtonElement,
  t: Translate,
) {
  const row = document.createElement("div");
  row.id = "report-source";
  const standalone =
    URL.canParse(claim) && !/\s/.test(claim) && url.safeParse(claim).success;
  const source: z.infer<typeof submittedSource> =
    data?.plan.source ??
    (standalone ? { kind: "url", url: claim } : { kind: "text" });
  const name = t(kinds[source.kind]);
  function link(label: string, href: string) {
    const a = document.createElement("a");
    a.textContent = label + " ↗";
    a.href = href;
    a.target = "_blank";
    a.rel = "noreferrer";
    a.title = href;
    row.append(a);
  }
  if (source.url) link(name + " · " + new URL(source.url).hostname, source.url);
  else if (source.kind === "text") {
    const button = chip("claim");
    button.textContent = name;
    row.append(button);
  } else row.append(name);
  if (source.archiveUrl && source.archiveUrl !== source.url)
    link(t("Archived copy"), source.archiveUrl);
  if (data?.circulation) {
    const { by, description, url } = data.circulation;
    const date = new Intl.DateTimeFormat(
      data.report?.language ?? data.plan.language ?? "en-GB",
      { dateStyle: "medium", timeZone: "UTC" },
    ).format(new Date(by));
    link(description + " · " + t("Circulating by") + " " + date, url);
  }
  return row;
}
