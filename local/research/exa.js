// https://exa.ai/pricing – Auto with default results and Contents with text only.
export const searchCost = 0.007,
  readCost = 0.001;
export function exa(apiKey, fetch) {
  // Keep the charge even when parsing, archiving or delivery fails after dispatch.
  async function request(path, body, signal, estimate, consume) {
    if (!apiKey?.trim()) {
      const error = Error(
        "Exa search is unavailable. Set EXA_API_KEY on the local server.",
      );
      error.code = "EXA_UNCONFIGURED";
      throw error;
    }
    signal?.throwIfAborted();
    let billed;
    try {
      const res = await fetch("https://api.exa.ai/" + path, {
        method: "POST",
        redirect: "error",
        headers: { "x-api-key": apiKey, "content-type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });
      if (!res.ok) throw Error("Exa returned HTTP " + res.status);
      const { results, costDollars } = await res.json();
      const total = costDollars?.total;
      if (Number.isFinite(total) && total >= 0) billed = total;
      signal?.throwIfAborted();
      if (!Array.isArray(results)) throw Error("Missing Exa results");
      const data = await consume(results);
      signal?.throwIfAborted();
      return { ...data, cost: billed ?? estimate };
    } catch (cause) {
      // A signal's reason can be shared by several interrupted requests.
      const error = new Error(cause?.message || "Exa request failed", {
        cause,
      });
      error.name = cause?.name || "Error";
      if (billed === undefined) error.uncertain = true;
      else error.cost = billed;
      throw error;
    }
  }
  return {
    search(query, { signal, endPublishedDate } = {}) {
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
        (results) => ({
          results: results.map(({ url, title, highlights, text }) => ({
            url,
            title: title || url,
            text: highlights?.join("\n") || text || "",
          })),
        }),
      );
    },
    contents(url, signal, archive) {
      return request(
        "contents",
        { urls: [url], text: true },
        signal,
        readCost,
        (results) => {
          const item = results.find((r) => (r.url ?? r.id) === url);
          if (!item?.text?.trim()) throw Error("No matching Exa text");
          return archive({ text: item.text, title: item.title || url });
        },
      );
    },
  };
}
