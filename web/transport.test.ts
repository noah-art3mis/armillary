import { test } from "vitest";
import assert from "node:assert/strict";
import { translate } from "./language.ts";
import { transport, failureText } from "./transport.ts";

test("a gateway HTML response preserves status and gives localized feedback", async () => {
  const t = translate("pt-BR");
  const { api } = transport(
    t,
    async () => new Response("<html>PRIVATE_MARKER</html>", { status: 502 }),
  );
  await assert.rejects(
    api("/api/config"),
    (e) =>
      e instanceof Error &&
      "status" in e &&
      e.status === 502 &&
      /servidor/.test(e.message) &&
      !e.message.includes("PRIVATE_MARKER"),
  );
});
test("recovery language follows the cause and selected locale", () => {
  const t = translate("pt-BR");
  assert.match(failureText({ code: "provider_credit" }, t), /créditos/);
  assert.match(failureText({ code: "save_failed" }, t), /salv/);
  assert.doesNotMatch(
    failureText({ code: "internal" }, t),
    /provedor|OpenRouter/,
  );
  assert.match(
    failureText({ code: "rate_limited" }, translate("es")),
    /ocupado/,
  );
});
test("guest failures and HTTP incidents do not ask for personal credentials or case resume", async () => {
  const t = translate("en");
  assert.doesNotMatch(
    failureText({ code: "provider_auth", recovery: "wait" }, t),
    /reconnect/i,
  );
  const { api } = transport(t, async () =>
    Response.json(
      { code: "internal", error: "Server issue", incidentId: "abc" },
      { status: 500 },
    ),
  );
  await assert.rejects(api("/api/config"), /Server issue.*abc/);
});
