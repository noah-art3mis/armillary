import test from "node:test";
import assert from "node:assert/strict";
import { formatStep } from "./terminal.js";
test("watch output separates a decision from its reason and the previous result", () => {
  const text = formatStep({
    type: "skill",
    at: "2026-12-19T03:58:00Z",
    decision: "continue",
    event: "lead",
    thread: "video",
    reason: "Find the original",
    previous: "Saw a clip.\u001b[2J",
    trigger: "claim",
  });
  assert.match(text, /Continue · Trace the original message/);
  assert.match(text, /\n  Find the original/);
  assert.match(text, /\n  Previous/);
  assert.ok(!text.includes("\u001b"));
});
test("queries, report and metrics read as plain lines", () => {
  assert.match(
    formatStep({ type: "web", search: true, text: "a\nb" }),
    /Search\n  a\n  b/,
  );
  const text = formatStep({
    type: "report",
    report: {
      verdict: "Refuted",
      facts: [
        { text: "Closed", citations: [{ url: "https://example.org/news" }] },
      ],
    },
    archive: { metrics: { toolCalls: 5, elapsedMs: 36000 } },
  });
  assert.match(text, /Refuted/);
  assert.match(text, /example.org/);
  assert.match(text, /5 tool calls/);
});
test("the verdict and origin follow the reader even for an English claim", () => {
  const text = formatStep(
    {
      type: "report",
      report: {
        claim: "Airport closed",
        facts: [],
        verdict: "Refuted",
        origin: null,
      },
    },
    false,
    "pt-BR",
  );
  assert.match(text, /Refutada/);
  assert.match(text, /Origem não identificada/);
});
