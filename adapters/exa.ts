import type { SearchResult } from "../domain/events.ts";
import { PublicError } from "../domain/rejection.ts";
import {
  publication,
  tooLate,
  verifyPublication,
} from "./research/publication.ts";
// https://exa.ai/pricing – Auto with default results and Contents with text only.
export const searchCost = 0.007,
  readCost = 0.001;
type Result = SearchResult & { id?: string; highlights?: string[] };
export function exa(
  currentKey: () => string | undefined,
  fetch: typeof globalThis.fetch,
  authorizeSearch?: (
    amount: number,
  ) => { settle(actual?: number): void } | undefined,
) {
  // Keep the charge even when parsing, archiving or delivery fails after dispatch.
  async function request<T extends object>(
    path: string,
    body: object,
    signal: AbortSignal | undefined,
    estimate: number,
    consume: (results: Result[]) => T | Promise<T>,
  ) {
    const apiKey = currentKey();
    if (!apiKey?.trim()) {
      const error = new PublicError(
        "Exa search is unavailable. Set ARMILLARY_EXA_API_KEY on the local server.",
      );
      error.searchUnavailable =
        "Do not retry search or Exa extraction until configured. You can still read public URLs directly and use supplied material. Record any remaining gaps.";
      throw error;
    }
    signal?.throwIfAborted();
    const hold = authorizeSearch?.(estimate);
    let billed;
    try {
      const res = await fetch("https://api.exa.ai/" + path, {
        method: "POST",
        redirect: "error",
        headers: { "x-api-key": apiKey, "content-type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });
      if (!res.ok) throw new PublicError("Exa returned HTTP " + res.status);
      const { results, costDollars } = (await res.json()) as {
        results: Result[];
        costDollars?: { total?: number };
      };
      const total = costDollars?.total;
      if (total !== undefined && Number.isFinite(total) && total >= 0)
        billed = total;
      hold?.settle(billed);
      signal?.throwIfAborted();
      if (!Array.isArray(results)) throw new PublicError("Missing Exa results");
      const data = await consume(results);
      signal?.throwIfAborted();
      return { ...data, cost: billed ?? estimate };
    } catch (cause) {
      // A signal's reason can be shared by several interrupted requests.
      const error: Error & { uncertain?: boolean; cost?: number } =
        cause instanceof PublicError
          ? cause
          : new Error("Exa request failed", { cause });
      error.name = (cause as Error)?.name || "Error";
      if (billed === undefined) error.uncertain = true;
      else error.cost = billed;
      throw error;
    }
  }
  return {
    prices: { search: searchCost, read: readCost },
    search(
      query: string,
      {
        signal,
        endPublishedDate,
      }: { signal?: AbortSignal; endPublishedDate?: string } = {},
    ) {
      return request(
        "search",
        {
          query,
          type: "auto",
          endPublishedDate,
          contents: { highlights: true },
        },
        signal,
        searchCost,
        (results) => {
          const kept = [];
          for (const {
            url,
            title,
            highlights,
            text,
            publishedDate,
          } of results) {
            const info = publication(publishedDate, endPublishedDate);
            if (tooLate(info, endPublishedDate)) continue;
            kept.push({
              url,
              title: title || url,
              text: highlights?.join("\n") || text || "",
              ...info,
            });
          }
          return {
            results: kept,
            ...(kept.length !== results.length && {
              excludedByDate: results.length - kept.length,
            }),
          };
        },
      );
    },
    contents<T extends object>(
      url: string,
      signal: AbortSignal | undefined,
      archive: (data: {
        text: string;
        title: string;
        publishedDate?: string;
        dateWarning?: string;
      }) => Promise<T>,
      endPublishedDate?: string,
    ) {
      return request(
        "contents",
        { urls: [url], text: true },
        signal,
        readCost,
        (results) => {
          const item = results.find((r) => (r.url ?? r.id) === url);
          if (!item?.text?.trim())
            throw new PublicError("No matching Exa text");
          return archive({
            text: item.text,
            title: item.title || url,
            ...verifyPublication(
              publication(item.publishedDate, endPublishedDate),
              endPublishedDate,
            ),
          });
        },
      );
    },
  };
}
