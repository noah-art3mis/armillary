import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { install } from "./collections.js";
import { serve } from "../local/http.js";
test("DRUID groups annotated passages, keeps labels off the draft and reveals native annotations only on demand", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "claims-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(
    join(dir, "druid.tsv"),
    "id\tclaim_id\tclaim\tclaim_date\tfactcheck_verdict\tevidence\tevidence_source\tis_gold\trelevant\tevidence_stance\na\tbay_1\tAirport closed\t2024-02-29\tHalf True\tRoad closed\thttps://example.org\tTrue\tTrue\tinsufficient-supports\nb\tbay_1\tAirport closed\t2024-02-29\tHalf True\tCargo\t-\tFalse\tFalse\tnot_applicable\n",
  );
  install(dir, dir, "druid");
  const { origin, close } = await serve({
    dir: join(dir, "local"),
    collectionDir: dir,
    env: {},
  });
  t.after(close);
  const get = async (path) =>
    (await fetch(origin + "/api/druid" + path)).json();
  assert.deepEqual(await get(""), [
    {
      id: "druid-bay_1",
      claim: "Airport closed",
      date: "2024-02-29",
      endPublishedDate: "2024-03-01T00:00:00.000Z",
    },
  ]);
  const ref = await get("/bay_1");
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
  const { benchmark } = await import("./collections.js");
  const dir = await mkdtemp(join(tmpdir(), "split-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const split of ["dev", "test", "train"]) {
    await writeFile(
      join(dir, split + ".csv"),
      'claimID,claim,label,claimURL,reason,publish date,climate\nbay-1,"North, Bay",mostly true,https://example.org,"A\nB",2024-04-03,None\nbay-2,South,0,,,2025-01-02,2024-12-31\nbay-3,,none,,,,\n',
    );
    const name = "multifc-" + split;
    assert.equal(install(dir, dir, name), 2);
    const blind = benchmark(dir, name);
    assert.deepEqual(blind[0], { claim: "North, Bay", id: name + "-bay-1" });
    assert.equal(blind[1].endPublishedDate, "2025-01-01T00:00:00.000Z");
    const ref = benchmark(dir, name, "bay-1");
    assert.equal(ref.label, split === "test" ? null : "mostly true");
    assert.equal(ref.justification, split === "test" ? undefined : "A\nB");
    assert.equal(
      benchmark(dir, name, "bay-2").label,
      split === "test" ? null : "0",
    );
  }
});
