import { z } from "zod";

const page = z.object({
  claims: z
    .array(
      z.object({
        text: z.string().optional(),
        claimReview: z
          .array(
            z.object({
              url: z.string().optional(),
              reviewDate: z.string().optional(),
              publisher: z.object({ name: z.string().optional() }).optional(),
            }),
          )
          .optional(),
      }),
    )
    .optional(),
  nextPageToken: z.string().optional(),
});

export async function googleChecks(
  query: string,
  key: string,
  request = fetch,
  signal?: AbortSignal,
) {
  if (!key || !query.trim())
    throw Error("Specify a public query and GOOGLE_FACT_CHECK_API_KEY");
  const url = new URL(
    "https://factchecktools.googleapis.com/v1alpha1/claims:search",
  );
  url.searchParams.set("query", query);
  const feed = [];
  const seen = new Set<string>();
  for (;;) {
    signal?.throwIfAborted();
    const response = await request(url, {
      headers: { "X-Goog-Api-Key": key },
      redirect: "error",
      signal,
    });
    if (!response.ok)
      throw Error("Google Fact Check search failed (" + response.status + ")");
    const { claims, nextPageToken } = page.parse(await response.json());
    for (const claim of claims ?? []) {
      for (const check of claim.claimReview ?? []) {
        feed.push({
          "@type": "ClaimReview",
          claimReviewed: claim.text,
          url: check.url,
          author: check.publisher,
          datePublished: check.reviewDate,
        });
      }
    }
    if (!nextPageToken) return feed;
    if (seen.has(nextPageToken)) throw Error("Repeated Google search page");
    seen.add(nextPageToken);
    url.searchParams.set("pageToken", nextPageToken);
  }
}
