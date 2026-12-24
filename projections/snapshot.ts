import type { Investigation } from "../domain/events.ts";
import { isObservation } from "../domain/premises.ts";
import { annualReportTitle } from "./document-title.ts";
export type Snapshot = Omit<
  Investigation,
  "documents" | "operations" | "pendingInput" | "intake" | "modelPending"
> & { readOnly?: boolean; start?: string };
export function snapshot({
  documents,
  operations,
  pendingInput,
  intake,
  modelPending,
  ...data
}: Investigation): Snapshot {
  const result: Snapshot = JSON.parse(JSON.stringify(data));
  // Keep page breaks and visual annotations out of the investigator's raw transcript.
  const resultTitles = new Map<string | undefined, string>();
  for (const event of result.events) {
    for (const hit of event.results ?? [])
      if (hit.url && hit.title && !/^https?:\/\//i.test(hit.title))
        resultTitles.set(hit.url, hit.title);
    if (event.type === "source") {
      const doc = documents[event.id];
      if (doc?.mime) event.mime = doc.mime;
      if (event.mime === "application/pdf" && /^https?:\/\//i.test(event.title))
        event.title =
          annualReportTitle(doc?.pages?.[0]) ??
          resultTitles.get(event.url) ??
          event.title;
      if (doc?.regions) event.regions = doc.regions;
      if (doc?.pages) event.pages = doc.pages;
    }
    if (isObservation(event)) {
      const pages = documents[event.parent]?.pages;
      if (pages)
        event.pageText = pages.find((page) => page.includes(event.quote));
    }
  }
  return result;
}
