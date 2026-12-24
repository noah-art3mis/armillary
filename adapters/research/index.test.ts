import type { TestContext } from "vitest";
import { z } from "zod";
import { caseState } from "../../checks/fixtures/cases.ts";
import { requestJSON } from "../../checks/fixtures/http.ts";
import { present } from "../../checks/fixtures/present.ts";

const fixtureDate = "2026-01-01T00:00:00.000Z";
import { test } from "vitest";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, rename } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { verify } from "../../domain/evidence.ts";
import { createResearch } from "./index.ts";

async function scratch(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), "armillary-research-"));
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
const data = Buffer.from(
  "NB24 departed at noon.\nThe terminal was closed.",
).toString("base64");

test("different appearances retain the same portable bytes and check the original passage", async (t) => {
  const dir = await scratch(t);
  const reader = createResearch({ dir });
  const doc = await reader.upload({ type: "text/plain", name: "Log", data });
  const other = await reader.upload({
    type: "text/plain",
    name: "Manifest",
    data,
  });
  assert.equal(other.key, doc.key);
  assert.equal(other.title, "Manifest");
  assert.equal(doc.title, "Log");
  assert.equal(doc.origin, "upload");
  assert.equal(doc.byteLength, Buffer.from(data, "base64").length);
  assert.equal(doc.cost, 0);
  assert.deepEqual(verify(doc, "NB24 departed at noon."), {
    quote: "NB24 departed at noon.",
    locator: "Characters 1–22",
  });
  assert.equal(verify(doc, "NB24 arrived at noon."), null);
  assert.equal(verify(doc, "  "), null);
  const moved = join(await scratch(t), "moved");
  await rename(dir, moved);
  const reopened = createResearch({ dir: moved });
  assert.deepEqual(await reopened.original(doc.key), {
    bytes: Buffer.from(data, "base64"),
    mime: "text/plain",
  });
  await assert.rejects(reader.original(doc.key));
  await assert.rejects(reopened.original("../secret"), /key/);
});

test("image intake retains bytes without inventing a transcript and refuses forged formats", async (t) => {
  const reader = createResearch({ dir: await scratch(t) });
  const image = {
    name: "Gate",
    type: "image/png",
    data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+B9wsAAAAASUVORK5CYII=",
  };
  const result = await reader.upload(image);
  assert.equal(result.text, "");
  assert.equal((await reader.original(result.key)).mime, image.type);
  await assert.rejects(reader.upload({ ...image, data }), /image/i);
  await assert.rejects(reader.upload({ ...image, data: "!!!" }), /base64/);
  await assert.rejects(
    reader.upload({ ...image, type: "text/html", data: "" }),
    /empty/i,
  );
  const html = await reader.upload({
    ...image,
    type: "text/html",
    data: Buffer.from(
      '<p>Check</p><script>avoid</script><a href="https://example.org/a">Flight</a>',
    ).toString("base64"),
  });
  assert.equal(html.text, "Check Flight");
  assert.equal(html.links[0].url, "https://example.org/a");
});

test("navigation stays out of research while citations and non-navigation pages survive", async (t) => {
  const reader = createResearch({ dir: await scratch(t) });
  const upload = (body: string) =>
    reader.upload({
      name: "Notice",
      type: "text/html",
      data: Buffer.from(body).toString("base64"),
    });
  const link = '<a href="https://example.org/log">Log</a>';
  const doc = await upload(
    '<nav><a href="https://example.org/policy">All Policy</a></nav><div role="navigation">' +
      link +
      "</div><article><p>Departures</p>" +
      link +
      "</article>",
  );
  assert.deepEqual(doc.links, [
    { url: "https://example.org/log", label: "Log" },
  ]);
  assert.equal(doc.text, "Departures Log");
  assert.equal((await upload("<nav>" + link + "</nav>")).text, "Log");
  const index = await upload(
    "<title>Airport index</title><nav>" + link + "</nav>",
  );
  assert.deepEqual(index.links, doc.links);
  assert.match(index.text, /Log/);
});
test("PDF claims are located on their page without joining across page boundaries", async (t) => {
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("no pdftotext");
  const reader = createResearch({ dir: await scratch(t) });
  const bytes = await readFile(
    new URL("../../bench/schedule/notice.pdf", import.meta.url),
  );
  const source = await reader.upload({
    name: "Notice",
    type: "application/pdf",
    data: bytes.toString("base64"),
  });
  assert.equal(source.title, "Universidade da Mare - oferta provisoria 2027.1");
  const direct = await createResearch({
    dir: await scratch(t),
    download: async () => ({ mime: "application/pdf", body: bytes }),
  }).read("https://example.org/928763.pdf");
  assert.equal(direct.title, source.title);
  assert.match(present(source.pages)[0], /Universidade/);
  assert.equal(verify(source, "Consultar turmas")?.locator, "Page 1");
  assert.equal(
    verify(
      {
        title: "Two pages",
        at: fixtureDate,
        origin: "upload",
        text: "one two",
        pages: ["one", "two"],
      },
      "one two",
    ),
    null,
  );
});

test("read follows public redirects, retains the original and resolves links relative to the final page", async (t) => {
  const bytes = Buffer.from(
    '<title>Airport</title><a href="log">View departures</a>',
  );
  const api = createResearch({
    dir: await scratch(t),
    download: async (url) =>
      url.endsWith("/start")
        ? { redirect: "/public/bulletin" }
        : { mime: "text/html", body: bytes },
  });
  const doc = await api.read("https://example.org/start");
  assert.equal(doc.origin, "direct");
  assert.equal(doc.url, "https://example.org/start");
  assert.equal(
    "finalUrl" in doc ? doc.finalUrl : undefined,
    "https://example.org/public/bulletin",
  );
  assert.equal(doc.title, "Airport");
  assert.equal(doc.links[0].url, "https://example.org/public/log");
  assert.deepEqual((await api.original(doc.key)).bytes, bytes);
  assert.equal(doc.cost, 0);
});

test("no fallback request for blocked, redirected private or cancelled reads", async (t) => {
  let count = 0;
  const api = createResearch({
    dir: await scratch(t),
    apiKey: "fictional",
    fetch: () => {
      count++;
      throw Error("unexpected");
    },
    download: async () => ({ redirect: "https://127.0.0.1/secret" }),
  });
  for (const url of [
    "https://localhost",
    "https://user@example.org",
    "https://10.0.0.1/",
    "http://example.org/",
    "https://example.org/redirect",
  ]) {
    await assert.rejects(
      api.read(url, { allowFallback: true }),
      /public HTTPS/,
    );
  }
  await assert.rejects(
    api.read("https://example.org/cancelled", {
      allowFallback: true,
      signal: AbortSignal.abort(),
    }),
    { name: "AbortError" },
  );
  assert.equal(count, 0);
});

test("search returns leads, read uses Exa text only after direct failure with explicit fallback permission", async (t) => {
  const calls: [string, unknown][] = [];
  const url = "https://example.org/bulletin";
  const api = createResearch({
    dir: await scratch(t),
    apiKey: "fictional",
    download: async () => {
      throw Error("HTTP 404");
    },
    fetch: async (endpoint, init) => {
      assert.ok(typeof endpoint === "string");
      calls.push([endpoint, requestJSON(init)]);
      assert.equal(init?.redirect, "error");
      assert.equal(new Headers(init?.headers).get("x-api-key"), "fictional");
      return Response.json(
        endpoint.endsWith("search")
          ? {
              results: [{ url, title: "Flight", highlights: ["A lead"] }],
              costDollars: { total: 0.005 },
            }
          : {
              results: [{ url, title: "Flight", text: "The actual passage." }],
            },
      );
    },
  });
  const leads = await api.search("flight");
  assert.deepEqual(leads, {
    results: [{ url, title: "Flight", text: "A lead" }],
    cost: 0.005,
  });
  await assert.rejects(api.read(url), /404/);
  const copy = await api.read(url, { allowFallback: true });
  assert.equal(copy.origin, "exa");
  assert.equal(copy.text, "The actual passage.");
  assert.equal(copy.cost, 0.001);
  assert.equal((await api.original(copy.key)).bytes.toString(), copy.text);
  assert.deepEqual(calls, [
    [
      "https://api.exa.ai/search",
      { query: "flight", type: "auto", contents: { highlights: true } },
    ],
    ["https://api.exa.ai/contents", { urls: [url], text: true }],
  ]);
});

test("a search highlight alone cannot be verified and Exa cannot substitute another URL", async (t) => {
  const url = "https://example.org/airport";
  const api = createResearch({
    dir: await scratch(t),
    apiKey: "fictional",
    download: async () => {
      throw Error("404");
    },
    fetch: async () =>
      Response.json({
        results: [
          {
            id: url,
            url: "https://example.org/other",
            text: "Not the requested record.",
          },
        ],
      }),
  });
  const [lead] = (await api.search("airport")).results;
  assert.equal(
    verify(
      { ...lead, title: lead.title ?? "", origin: "search", at: fixtureDate },
      lead.text,
    ),
    null,
  );
  await assert.rejects(
    api.read(url, { allowFallback: true }),
    /matching Exa text/,
  );
});
test("direct originals survive fallback when HTML has no extractable text", async (t) => {
  const url = "https://example.org/airport";
  const body = Buffer.from("<script>render()</script>");
  const api = createResearch({
    dir: await scratch(t),
    apiKey: "fictional",
    download: async () => ({ mime: "text/html", body }),
    fetch: async () =>
      Response.json({ results: [{ url, text: "Third-party copy." }] }),
  });
  const source = await api.read(url, { allowFallback: true });
  assert.equal(source.origin, "exa");
  assert.ok("direct" in source && source.direct);
  assert.deepEqual((await api.original(source.direct.key)).bytes, body);
  assert.equal(verify(source, "Third-party copy.")?.locator, "Characters 1–17");
});

test("quote verification preserves block boundaries without breaking inline words", async (t) => {
  const reader = createResearch({ dir: await scratch(t) });
  const html =
    "<h4>North</h4><h5>bound</h5><h6>gate</h6><blockquote>South</blockquote><main>bound</main><p>Air<em>port</em></p>";
  const source = await reader.upload({
    type: "text/html",
    name: "Notice",
    data: Buffer.from(html).toString("base64"),
  });
  assert.equal(source.text, "North bound gate South bound Airport");
  assert.equal(verify(source, "Northbound"), null);
});

test("late responses cannot publish or save cancelled work", async (t) => {
  const url = "https://example.org/archive";
  for (const stage of ["direct", "fallback", "search", "store"]) {
    const controller = new AbortController();
    const signal = controller.signal;
    const writes: string[] = [];
    const api = createResearch({
      dir: await scratch(t),
      apiKey: "fictional",
      objects: {
        async get() {
          return assert.fail("Unexpected original lookup");
        },
        async put(key) {
          writes.push(key);
          if (stage === "store") controller.abort();
        },
      },
      async download() {
        if (stage === "fallback") throw Error("HTTP 404");
        if (stage === "direct") controller.abort();
        return { mime: "text/plain", body: Buffer.from("Gate A") };
      },
      async fetch() {
        controller.abort();
        return Response.json({
          results: [{ url, text: "The terminal is open." }],
          costDollars: { total: 0.002 },
        });
      },
    });
    await assert.rejects(
      stage === "search"
        ? api.search("airport", { signal })
        : api.read(url, { allowFallback: true, signal }),
      stage === "fallback" || stage === "search"
        ? { name: "AbortError", cost: 0.002 }
        : { name: "AbortError" },
    );
    assert.equal(writes.length, stage === "store" ? 1 : 0);
  }
});

test("failed paid requests retain the billed amount or report uncertain cost", async (t) => {
  const url = "https://example.org/airport";
  const options = {
    dir: await scratch(t),
    apiKey: "fictional",
    download: async () => {
      throw Error("404");
    },
  };
  const bad = createResearch({
    ...options,
    fetch: async () =>
      Response.json({ results: [], costDollars: { total: 0.003 } }),
  });
  await assert.rejects(bad.read(url, { allowFallback: true }), { cost: 0.003 });
  const offline = createResearch({
    ...options,
    fetch: async () => {
      throw Error("dropped connection");
    },
  });
  await assert.rejects(offline.search("airport"), { uncertain: true });
  const disk = createResearch({
    ...options,
    objects: {
      async get() {
        return assert.fail("Unexpected original lookup");
      },
      async put() {
        throw Error("disk full");
      },
    },
    fetch: async () =>
      Response.json({
        results: [{ url, text: "Gate B" }],
        costDollars: { total: 0.004 },
      }),
  });
  await assert.rejects(disk.read(url, { allowFallback: true }), {
    cost: 0.004,
  });
});

test("Exa receives the exclusive publication cutoff on dated searches", async (t) => {
  const endPublishedDate = "2025-01-01T00:00:00.000Z";
  const request = z.object({ endPublishedDate: z.string() });
  let body: z.infer<typeof request> | undefined;
  const api = createResearch({
    dir: await scratch(t),
    apiKey: "fictional",
    fetch: async (endpoint, init) => {
      body = request.parse(requestJSON(init));
      return Response.json({ results: [] });
    },
  });
  await api.search("flight", { endPublishedDate });
  assert.equal(present(body).endPublishedDate, endPublishedDate);
});

test("publication cutoff filters late Exa results before snippets reach the investigator", async (t) => {
  const endPublishedDate = "2025-05-13T00:00:00.000Z";
  const results = [
    "2025-05-12T23:59:59Z",
    endPublishedDate,
    "2025-05-13T02:01:00+02:00",
  ].map((publishedDate, i) => ({
    url: "https://example.org/" + i,
    publishedDate,
    highlights: ["Flight " + i],
  }));
  const api = createResearch({
    dir: await scratch(t),
    apiKey: "fictional",
    fetch: async () => Response.json({ results }),
  });
  const response = await api.search("flight", { endPublishedDate });
  assert.deepEqual(
    response.results.map((r) => r.publishedDate),
    [results[0].publishedDate],
  );
  assert.equal(response.excludedByDate, 2);
  assert.doesNotMatch(JSON.stringify(response), /Flight 1/);
  assert.equal((await api.search("flight")).results.length, 3);
});
test("publication cutoff rejects late direct pages and Exa fallback text before saving", async (t) => {
  const endPublishedDate = "2025-05-13T00:00:00.000Z",
    url = "https://example.org/flight";
  const api = createResearch({
    dir: await scratch(t),
    apiKey: "fictional",
    download: async (link) => {
      if (link.endsWith("fallback")) throw Error("not accessible");
      const meta = link.endsWith("structured")
        ? '<script type="application/ld+json">{"@type":"NewsArticle","datePublished":"2025-05-13T15:49:53+00:00"}</script>'
        : '<meta property="article:published_time" content="2025-05-13 15:49:53.592277+00:00">';
      return {
        mime: "text/html",
        body: Buffer.from(meta + "<p>Late news</p>"),
      };
    },
    fetch: async () =>
      Response.json({
        results: [
          {
            url: url + "/fallback",
            text: "Late news",
            publishedDate: endPublishedDate,
          },
        ],
      }),
  });
  for (const suffix of ["", "/structured", "/fallback"])
    await assert.rejects(
      api.read(url + suffix, { endPublishedDate, allowFallback: true }),
      /cutoff/,
    );
  assert.equal((await api.read(url)).text, "Late news");
});

test("publication cutoff leaves undated results and reads available with a warning", async (t) => {
  const endPublishedDate = "2025-05-13T00:00:00.000Z",
    url = "https://example.org/undated";
  const api = createResearch({
    dir: await scratch(t),
    apiKey: "fictional",
    fetch: async () =>
      Response.json({
        results: [{ url, highlights: ["Departure"], publishedDate: "unknown" }],
      }),
    download: async () => ({
      mime: "text/html",
      body: Buffer.from("<p>Departures</p>"),
    }),
  });
  const { results } = await api.search("flight", { endPublishedDate });
  assert.match(present(results[0].dateWarning), /unavailable/);
  const doc = await api.read(url, { endPublishedDate });
  assert.ok("dateWarning" in doc && typeof doc.dateWarning === "string");
  assert.match(doc.dateWarning, /unavailable/);
  assert.equal(doc.text, "Departures");
  const unrestricted = await api.read(url);
  assert.equal(
    "dateWarning" in unrestricted ? unrestricted.dateWarning : undefined,
    undefined,
  );
});

test("a later embedded video or related article does not change the publication date of the page", async (t) => {
  const api = createResearch({
    dir: await scratch(t),
    download: async () => ({
      mime: "text/html",
      body: Buffer.from(`<script type="application/ld+json">{"@graph":[
{"@type":["Article","NewsArticle"],"datePublished":"2025-05-10","url":"https://example.org/flight"},
{"@type":"VideoObject","datePublished":"2025-05-15"},
{"@type":"NewsArticle","url":"https://example.org/other","datePublished":"2025-05-16"}
]}</script><p>Flight schedule</p>`),
    }),
  });
  const doc = await api.read("https://example.org/flight", {
    endPublishedDate: "2025-05-13T00:00:00Z",
  });
  assert.equal(
    "publishedDate" in doc ? doc.publishedDate : undefined,
    "2025-05-10",
  );
});
test("saved PDF cards reuse the matching search title without changing the archive", async () => {
  const { snapshot } = await import("../../projections/snapshot.ts");
  const url = "https://example.org/987.pdf";
  const state = caseState({
    documents: {
      doc: {
        mime: "application/pdf",
        origin: "direct",
        text: "",
        title: url,
        at: fixtureDate,
      },
    },
    events: [
      {
        type: "search",
        id: "search",
        parent: "claim",
        title: "Closure",
        at: fixtureDate,
        query: "airport",
        results: [{ title: "Airport closure notice", url }],
      },
      {
        type: "source",
        title: url,
        url,
        id: "doc",
        at: fixtureDate,
        parent: "search",
        origin: "direct",
        capturedAt: fixtureDate,
      },
    ],
  });
  assert.equal(snapshot(state).events[1].title, "Airport closure notice");
  assert.equal(state.events[1].title, url);
});
test("annual report covers identify the publisher and period even when metadata names a section", async () => {
  const { snapshot } = await import("../../projections/snapshot.ts");
  const url = "https://example.org/987.pdf";
  for (const cover of [
    "G.6 North Bay Airport 2008/09 annual report",
    "North Bay Airport 2008/09 annual report Introduction",
  ]) {
    const state = caseState({
      documents: {
        doc: {
          mime: "application/pdf",
          pages: [cover],
          origin: "direct",
          text: cover,
          title: url,
          at: fixtureDate,
        },
      },
      events: [
        {
          type: "search",
          id: "search",
          parent: "claim",
          title: "Overview",
          at: fixtureDate,
          query: "annual report",
          results: [{ title: "Commissioner's overview", url }],
        },
        {
          type: "source",
          title: url,
          url,
          id: "doc",
          at: fixtureDate,
          parent: "search",
          origin: "direct",
          capturedAt: fixtureDate,
        },
      ],
    });
    assert.equal(
      snapshot(state).events[1].title,
      "North Bay Airport 2008/09 annual report",
    );
  }
});

test("PDF extraction yields the event loop before processing finishes", async (t) => {
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("no pdftotext");
  const { extract } = await import("./documents.ts");
  const bytes = await readFile(
    new URL("../../bench/schedule/notice.pdf", import.meta.url),
  );
  let yielded = false;
  setImmediate(() => {
    yielded = true;
  });
  const doc = await extract(bytes, "application/pdf");
  assert.ok(doc.text);
  assert.ok(yielded);
});
test("pausing during PDF extraction prevents an archive write", async (t) => {
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("no pdftotext");
  const bytes = await readFile(
    new URL("../../bench/schedule/notice.pdf", import.meta.url),
  );
  for (const source of ["read", "upload"]) {
    const controller = new AbortController();
    let writes = 0;
    const reader = createResearch({
      dir: await scratch(t),
      objects: {
        async get() {
          return assert.fail("Unexpected original lookup");
        },
        put: async () => {
          writes++;
        },
      },
      download: async () => ({ mime: "application/pdf", body: bytes }),
    });
    const pending =
      source === "read"
        ? reader.read("https://example.org/notice.pdf", {
            signal: controller.signal,
          })
        : reader.upload(
            {
              type: "application/pdf",
              data: bytes.toString("base64"),
              name: "notice.pdf",
            },
            controller.signal,
          );
    setImmediate(() => controller.abort());
    await assert.rejects(pending, { name: "AbortError" });
    assert.equal(writes, 0);
  }
});

test("an active investigation uses the latest Exa key and stops sending searches after removal", async (t) => {
  let key: string | undefined = "original";
  const used: (string | null)[] = [];
  const research = createResearch({
    dir: await scratch(t),
    get apiKey() {
      return key;
    },
    fetch: async (_url, init) => {
      used.push(new Headers(init?.headers).get("x-api-key"));
      return Response.json({ results: [] });
    },
  });
  await research.search("airport");
  key = "replacement";
  await research.search("departures");
  assert.deepEqual(used, ["original", "replacement"]);
  key = undefined;
  await assert.rejects(research.search("arrivals"), /unavailable/);
  assert.equal(used.length, 2);
});
