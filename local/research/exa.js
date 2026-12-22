// https://exa.ai/pricing – Auto with default results and Contents with text only.
export const searchCost = 0.007,
  readCost = 0.001;
export function exa(apiKey, fetch) {
  async function request(path, body, signal, estimate) {
    if (!apiKey) throw Error("Exa requires EXA_API_KEY");
    signal?.throwIfAborted();
    const res = await fetch("https://api.exa.ai/" + path, {
      method: "POST",
      redirect: "error",
      headers: { "x-api-key": apiKey, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) throw Error("Exa returned HTTP " + res.status);
    const { results, costDollars } = await res.json();
    if (!Array.isArray(results)) throw Error("Missing Exa results");
    const total = costDollars?.total;
    return {
      results,
      cost: Number.isFinite(total) && total >= 0 ? total : estimate,
    };
  }
  return {
    async search(query, { signal } = {}) {
      const { results, cost } = await request(
        "search",
        { query, type: "auto", contents: { highlights: true } },
        signal,
        searchCost,
      );
      return {
        results: results.map(({ url, title, highlights, text }) => ({
          url,
          title: title || url,
          text: highlights?.join("\n") || text || "",
        })),
        cost,
      };
    },
    async contents(url, signal) {
      const { results, cost } = await request(
        "contents",
        { urls: [url], text: true },
        signal,
        readCost,
      );
      const item = results.find((r) => r.url === url || r.id === url);
      if (!item?.text?.trim()) throw Error("No matching Exa text");
      return { text: item.text, title: item.title || url, cost };
    },
  };
}
