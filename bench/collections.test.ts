import { test } from "vitest";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { install } from "./collections.ts";
import { collectionReference } from "./samples.ts";
import { serve } from "../local/http.ts";
test("DRUID groups annotated passages, keeps labels off the draft and reveals native annotations only on demand", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "claims-"));
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  await writeFile(
    join(dir, "druid.tsv"),
    "id\tclaim_id\tclaim\tclaim_date\tclaimant\tfactcheck_verdict\tevidence\tevidence_source\tevidence_date\tis_gold\trelevant\tevidence_stance\na\tbay_1\tAirport closed\t2024-02-29\tPat\tHalf True\tRoad closed\thttps://example.org\t2024-03-01\tTrue\tTrue\tinsufficient-supports\nb\tbay_1\tAirport closed\t2024-02-29\tPat\tHalf True\tCargo\thttps://example.org\t2024-02-28\tFalse\tFalse\tnot_applicable\n",
  );
  install(dir, dir, "druid");
  const { origin, close } = await serve({
    dir: join(dir, "local"),
    collectionDir: dir,
    env: {},
  });
  t.onTestFinished(close);
  const get = async (path: string) =>
    (await fetch(origin + "/api/druid" + path)).json();
  assert.deepEqual(await get(""), [
    {
      id: "druid-bay_1",
      metadata: {
        claimant: "Pat",
        passages: 2,
        sources: 1,
        earliest: "2024-02-28",
        latest: "2024-03-01",
      },
      claim: "Airport closed",
      date: "2024-02-29",
      endPublishedDate: "2024-03-01T00:00:00.000Z",
    },
  ]);
  const ref = collectionReference.parse(await get("/bay_1"));
  assert.ok(ref.evidence);
  assert.equal(ref.label, "Half True");
  assert.deepEqual(
    ref.evidence.map((e) => [e.id, e.relevant, e.stance, e.gold]),
    [
      ["a", true, "insufficient-supports", true],
      ["b", false, "not_applicable", false],
    ],
  );
  assert.equal((await fetch(origin + "/api/druid/unknown")).status, 404);
});

test("MultiFC preserves publisher labels and quoted CSV, withholds test answers and never uses fact-check publication as the cutoff", async (t) => {
  const { benchmark } = await import("./collections.ts");
  const dir = await mkdtemp(join(tmpdir(), "split-"));
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  for (const split of ["dev", "test", "train"]) {
    await writeFile(
      join(dir, split + ".csv"),
      'claimID,claim,label,claimURL,reason,publish date,climate,speaker,checker,categories\nbay-1,"North, Bay",mostly true,https://archive.example.org/https://news.example.com/story,"A\nB",2024-04-03,None,Robin,Lee,Travel\nbay-2,South,0,/story,,2025-01-02,2024-12-31,None,None,None\nbay-3,,none,,,,,,,\n',
    );
    const name = "multifc-" + split;
    assert.equal(install(dir, dir, name), 2);
    const blind = benchmark(dir, name);
    assert.deepEqual(blind[0], {
      claim: "North, Bay",
      id: name + "-bay-1",
      metadata: {
        linkHost: "archive.example.org",
        speaker: "Robin",
        checker: "Lee",
        categories: "Travel",
        published: "2024-04-03",
      },
    });
    assert.equal(blind[1].metadata.linkHost, undefined);
    assert.equal(blind[1].endPublishedDate, "2025-01-01T00:00:00.000Z");
    const ref = benchmark(dir, name, "bay-1");
    assert.ok(ref);
    assert.equal(ref.label, split === "test" ? null : "mostly true");
    assert.equal(ref.justification, split === "test" ? undefined : "A\nB");
    const second = benchmark(dir, name, "bay-2");
    assert.ok(second);
    assert.equal(second.label, split === "test" ? null : "0");
  }
});

test("FACTCK.BR uses source row ids and reserves publication dates and ratings for their correct roles", async (t) => {
  const { publicBenchmarks } = await import("../web/public-benchmarks.ts");
  const dir = await mkdtemp(join(tmpdir(), "factck-"));
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const tsv = [
    "URL\tAuthor\tdatePublished\tclaimReviewed\treviewBody\ttitle\tratingValue\tbestRating\talternativeName",
    "https://aosfatos.org/skip\tx\t2019-01-01\t \tmissing\ttitle\t0\t8\tFalso",
    "https://apublica.org/bay\tx\t2019-01-02 09:03:10\tNorth Bay closed.\tDeparture\tVerdict\t0\t8\tFalso",
    "https://aosfatos.org/example\tx\t2019-01-03\tNorth Bay open.\t\tArticle\t\t8\t",
  ].join("\n");
  await writeFile(join(dir, "FACTCKBR.tsv"), tsv);
  assert.equal(install(dir, dir, "factck"), 2);
  const { origin, close } = await serve({
    dir: join(dir, "local"),
    collectionDir: dir,
    env: {},
  });
  t.onTestFinished(close);
  const local = async (path: string): Promise<unknown> =>
    (await fetch(origin + "/api/factck" + path)).json();
  const samples = await local("");
  assert.ok(Array.isArray(samples));
  assert.deepEqual(samples[0], {
    id: "factck-2",
    claim: "North Bay closed.",
    metadata: { checker: "Truco (Agência Pública)", published: "2019-01-02" },
  });
  const ref = collectionReference.parse(await local("/2"));
  assert.equal(ref.label, "Falso");
  assert.equal(ref.justification, "Departure");
  assert.equal(ref.fact_checking_article, "https://apublica.org/bay");
  assert.equal(collectionReference.parse(await local("/3")).label, undefined);
  const load = publicBenchmarks(async (url, options) => {
    assert.equal(
      new URL(url instanceof Request ? url.url : url).hostname,
      "raw.githubusercontent.com",
    );
    assert.equal(options?.credentials, "omit");
    assert.equal(options?.referrerPolicy, "no-referrer");
    return new Response(tsv);
  });
  const browser = await load("factck");
  assert.deepEqual(browser.samples, samples);
  assert.deepEqual(browser.references.get("2"), ref);
});
