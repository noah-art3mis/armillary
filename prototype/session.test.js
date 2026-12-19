import { test } from "node:test";
import assert from "node:assert/strict";
import { trace, records, loadNotes, steps } from "./session.js";
test("the rumour follows explicit references and ends at an unattributed message", () => {
  assert.deepEqual(trace(records, "post"), ["post", "article", "message"]);
  assert.deepEqual(trace(records, "bulletin"), ["bulletin"]);
  assert.deepEqual(trace({ ...records, article: { cites: "post" } }, "post"), [
    "post",
    "article",
  ]);
  assert.deepEqual(
    trace({ ...records, article: { cites: "missing" } }, "post"),
    ["post", "article"],
  );
});
test("a stored instruction keeps its target and user text", () => {
  const notes = [
    { target: "message", text: "<check passenger>", time: "15:32" },
  ];
  assert.deepEqual(loadNotes(JSON.stringify(notes)), notes);
  for (const raw of ["oops", "{}", "null", '[{"target":"toString"}]'])
    assert.deepEqual(loadNotes(raw), []);
});
test("replay distinguishes tracing a rumour from checking a claim", () => {
  assert.deepEqual(steps("trace"), ["post", "article", "message", "report"]);
  assert.deepEqual(steps("replay"), [
    "post",
    "main",
    "claim",
    "reporting",
    "search",
    "bulletin",
    "archive",
    ...steps("trace").slice(1),
  ]);
});
test("verification starts at the post and keeps quoted documents separate", () => {
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(records).map(([id, r]) => [id, [r.kind, r.parent]]),
    ),
    {
      post: ["Source", undefined],
      main: ["Main claim", "post"],
      claim: ["Subclaim", "main"],
      reporting: ["Subclaim", "main"],
      search: ["Question", "claim"],
      bulletin: ["Evidence", "search"],
      archive: ["Evidence", "search"],
      article: ["Document", "reporting"],
      message: ["Document", "article"],
    },
  );
  assert.equal(records.message.edge, "cites");
  for (const part of [records.claim, records.reporting])
    assert.ok(records.post.detail.includes(part.summary));
  assert.match(records.search.summary, /\?$/);
});
