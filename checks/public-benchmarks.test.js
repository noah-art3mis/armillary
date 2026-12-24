import { test } from "vitest";
import assert from "node:assert/strict";
import { publicBenchmarks } from "../web/public-benchmarks.ts";
const sources = {
  "dev.json": JSON.stringify([
    {
      claim: "North Bay closed",
      label: "False",
      claim_date: "1-2-2025",
      speaker: "Lee",
    },
  ]),
  "druid.tsv":
    "claim_id\tclaim\tfactcheck_verdict\tevidence\trelevant\tis_gold\tclaim_date\n42\tNorth Bay closed\tFalse\tDeparture\tTrue\tFalse\t2025-02-01",
  "dev.csv":
    "claimID,claim,label,reason,climate\ncase-1,North Bay closed,False,Departure,2025-02-01",
};
test("hosted tabs read fixed public releases once and expose answers only in references", async () => {
  let calls = 0;
  const load = publicBenchmarks(async (url, options) => {
    calls++;
    assert.equal(new URL(url).origin, "https://huggingface.co");
    assert.equal(options.credentials, "omit");
    assert.equal(options.referrerPolicy, "no-referrer");
    return new Response(sources[url.split("/").at(-1)]);
  });
  for (const [dataset, id] of [
    ["averitec", "0"],
    ["druid", "42"],
    ["multifc-dev", "case-1"],
  ]) {
    const [a, b] = await Promise.all([load(dataset), load(dataset)]);
    assert.equal(a, b);
    const [item] = a.samples;
    assert.equal(item.id, dataset + "-" + id);
    assert.equal(item.endPublishedDate, "2025-02-02T00:00:00.000Z");
    assert.doesNotMatch(JSON.stringify(item), /False|Departure/);
    assert.equal(a.references.get(id).label, "False");
  }
  assert.equal(calls, 3);
});
test("failed loads can retry without leaking searches or case data", async () => {
  let fails = true;
  const load = publicBenchmarks(async () =>
    fails
      ? new Response(null, { status: 503 })
      : new Response(sources["dev.json"]),
  );
  await assert.rejects(load("averitec"));
  fails = false;
  assert.equal((await load("averitec")).samples.length, 1);
});
test("leaving a tab aborts the stalled response body and reopening starts a fresh load", async () => {
  let started = Promise.withResolvers(),
    attempts = 0;
  const load = publicBenchmarks(async (_, options) => {
    if (++attempts > 1) return new Response(sources["dev.json"]);
    return {
      ok: true,
      json: () =>
        new Promise((_, reject) => {
          started.resolve(options.signal);
          options.signal?.addEventListener("abort", () =>
            reject(options.signal.reason),
          );
        }),
    };
  });
  const controller = new AbortController();
  const stalled = load("averitec", controller.signal);
  const signal = await started.promise;
  controller.abort();
  assert.equal(signal?.aborted, true);
  await assert.rejects(stalled);
  assert.equal((await load("averitec")).samples.length, 1);
});
