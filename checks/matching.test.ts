import type { TestContext } from "vitest";
import * as publicationPolicy from "../adapters/research/publication.ts";
import { caseState, fixtureResearch, memoryStore } from "./fixtures/cases.ts";
import { present } from "./fixtures/present.ts";
import { toolData, toolResult } from "./fixtures/messages.ts";
import { googleChecks } from "../adapters/google-checks.ts";
import assert from "node:assert/strict";
import { test } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { recorded } from "../fixtures/airport.ts";
import { openCases } from "../adapters/workspace.ts";
import { importChecks, findChecks } from "../adapters/sqlite/claim-checks.ts";

async function library(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), "matching-"));
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return { dir, claimIndex: join(dir, "checks.sqlite") };
}
const partial = {
  "@type": "ClaimReview",
  claimReviewed: "Bay judges were nominated during voting.",
  url: "https://news.example/one",
  reviewRating: { alternateName: "True" },
};
const full = {
  ...partial,
  claimReviewed: "Bay judges were nominated and installed during voting.",
  url: "https://news.example/two",
  author: { name: "News" },
  datePublished: "2024-01-01",
};
test("claim index keeps distinct scopes, accepts JSON-LD, omits ratings and handles search punctuation", async (t) => {
  const { claimIndex } = await library(t);
  importChecks(claimIndex, {
    "@graph": [partial, full, full, { ...full, url: "javascript:alert(1)" }],
  });
  assert.deepEqual(findChecks(claimIndex, 'installed "BAY"'), [
    {
      claim: full.claimReviewed,
      url: full.url,
      publisher: "News",
      date: "2024-01-01",
    },
  ]);
  assert.equal(findChecks(claimIndex, "nominated voting").length, 2);
  assert.deepEqual(findChecks(claimIndex, "*"), []);
  assert.deepEqual(findChecks(claimIndex, "unrelated"), []);
});
test("Google imports every public search page and deduplicates on reimport", async (t) => {
  const { claimIndex } = await library(t);
  const pages: (string | null)[] = [];
  const feed = await googleChecks("Bay", "key", async (url, options) => {
    assert.ok(url instanceof URL);
    assert.equal(url.searchParams.get("query"), "Bay");
    assert.equal(new Headers(options?.headers).get("X-Goog-Api-Key"), "key");
    const next = url.searchParams.get("pageToken");
    pages.push(next);
    const item = next ? full : partial;
    return Response.json({
      claims: [
        {
          text: item.claimReviewed,
          claimReview: [{ url: item.url, textualRating: "True" }],
        },
      ],
      nextPageToken: next ? "" : "second",
    });
  });
  assert.deepEqual(pages, [null, "second"]);
  importChecks(claimIndex, feed);
  importChecks(claimIndex, feed);
  assert.equal(findChecks(claimIndex, "Bay").length, 2);
});
test("prior keeps published leads separate from owner history and skips historical and blind submissions", async (t) => {
  const { dir, claimIndex } = await library(t);
  importChecks(claimIndex, [partial, full]);
  const replies: ReturnType<typeof toolData>[] = [];
  const app = openCases({
    dir,
    claimIndex,
    providers: {
      connect: async () =>
        recorded((messages) => {
          const last = toolResult(messages.at(-1));
          if (last) {
            replies.push(toolData(last));
            return ["Done."];
          }
          return [
            [
              "prior",
              {
                parent: "claim",
                purpose: "Find previous checks",
                query: "voting nominated",
              },
            ],
          ];
        }),
    },
  });
  try {
    for (const fields of [
      {},
      { benchmark: true },
      { sampleId: "averitec-42" },
      { endPublishedDate: "2026-01-01T00:00:00.000Z" },
    ] as const) {
      const { id } = await app.create({
        provider: "openrouter",
        text: "Verify the court appointments.",
        ...fields,
      });
      await app.idle(id);
      const result = present(replies.at(-1));
      assert.deepEqual(result.cases, []);
      if (Object.keys(fields).length)
        assert.equal(result.publishedChecks, undefined);
      else {
        assert.equal(present(result.publishedChecks).length, 2);
        assert.deepEqual(
          app.get(id).events.find((e) => e.id === result.id)?.publishedChecks,
          result.publishedChecks,
        );
      }
    }
  } finally {
    await app.close();
  }
});
test("earlier case titles match reordered keywords without declaring identical claims", async (t) => {
  const { searchPrior } = await import("../domain/prior.ts");
  const history = [
    {
      id: "first",
      title: "North Bay judges installed during voting",
      events: [],
    },
  ];
  assert.deepEqual(
    searchPrior(caseState(), "voting Bay", history, publicationPolicy),
    [{ id: "first", title: history[0].title }],
  );
  assert.deepEqual(
    searchPrior(caseState(), "   ", history, publicationPolicy),
    [],
  );
});
test("blind cases cannot discover, inspect or copy a previous investigation", async () => {
  const { caseRecall } = await import("../application/recall.ts");
  const previous = caseState({
    id: "previous",
    title: "Bay judges nominated",
    events: [
      {
        id: "finding",
        at: "2026-01-01T00:00:00.000Z",
        parent: "claim",
        type: "finding",
        title: "False",
        relation: "contradicts",
        links: [],
      },
    ],
  });
  for (const flag of [
    { benchmark: true },
    { sampleId: "averitec-42" },
  ] as const) {
    const { recall, copy } = caseRecall({
      state: caseState({ id: "current", ...flag }),
      store: {
        ...memoryStore(),
        histories: () => [previous],
        list: () => [previous],
      },
      settings: () => ({}),
      current: () => previous,
      publicationPolicy,
      sources: () => fixtureResearch(),
      research: fixtureResearch(),
      signal: new AbortController().signal,
    });
    assert.deepEqual(recall({ query: "Bay" }), []);
    assert.throws(
      () => recall({ query: "Bay", caseId: previous.id }),
      /Previous case not found/,
    );
    await assert.rejects(
      copy(previous.id, "source"),
      /Previous case not found/,
    );
  }
});
test("Google import propagates cancellation across pages and stops at permanent failures", async () => {
  const controller = new AbortController();
  await assert.rejects(
    googleChecks(
      "public",
      "key",
      async (url, options) => {
        assert.equal(options?.signal, controller.signal);
        controller.abort();
        return Response.json({ nextPageToken: "another" });
      },
      controller.signal,
    ),
    { name: "AbortError" },
  );
  await assert.rejects(
    googleChecks(
      "public",
      "key",
      async () => new Response(null, { status: 403 }),
    ),
    /403/,
  );
});

test("FACTCK.BR imports public claim wording, publication day and publisher without ratings", async (t) => {
  const { importFactck } = await import("../local/factck.ts");
  const { claimIndex } = await library(t);
  const tsv = [
    "URL\tAuthor\tdatePublished\tclaimReviewed\treviewBody\talternativeName",
    "https://aosfatos.org/example\thttps:www.aosfatos.org\t2019-04-01\tNorth Bay closed.\tPrivate\tFalse",
    "https://apublica.org/example\tbad\t2017-02-14\tNorth Bay reopened.\tPrivate\tTrue",
    "https://piaui.folha.uol.com.br/lupa/example\tbad\t2018-09-02 02:00:00\tBay airport closed.\tPrivate\tFalse",
    "https://apublica.org/blank\tbad\t2017-02-14\t \tPrivate\tFalse",
  ].join("\n");
  importFactck(claimIndex, tsv);
  const rows = findChecks(claimIndex, "bay").sort((a, b) => {
    assert.ok(a.date && b.date);
    return a.date.localeCompare(b.date);
  });
  assert.deepEqual(
    rows.map((r) => [r.publisher, r.date]),
    [
      ["Truco (Agência Pública)", "2017-02-14"],
      ["Agência Lupa", "2018-09-02"],
      ["Aos Fatos", "2019-04-01"],
    ],
  );
  assert.deepEqual(findChecks(claimIndex, "North closed"), [
    {
      claim: "North Bay closed.",
      url: "https://aosfatos.org/example",
      publisher: "Aos Fatos",
      date: "2019-04-01",
    },
  ]);
  assert.deepEqual(findChecks(claimIndex, "Private"), []);
});
