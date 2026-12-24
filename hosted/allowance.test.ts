import { AsyncLocalStorage } from "node:async_hooks";
import type { TestContext } from "vitest";
import { access, type Browser } from "./access.ts";
import type { Settings } from "./server.ts";
import {
  caseState,
  fixtureDiagnostics,
  fixtureSession,
} from "../checks/fixtures/cases.ts";
import { hostedSettings } from "../checks/fixtures/hosted.ts";
import { requestMessage } from "../checks/fixtures/http.ts";
import { present } from "../checks/fixtures/present.ts";
import { investigator } from "../application/investigator.ts";
import * as diagnostics from "../diagnostics.ts";
import { tmpdir } from "node:os";
import { test, vi } from "vitest";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { allowance } from "./allowance.ts";
import { defaultModel } from "../adapters/openrouter/catalog.ts";
const guest = {
  ...caseState(),
  modelId: defaultModel,
  funding: { openrouter: "guest", exa: "guest" },
} as const;
const config = hostedSettings();
function setup(t: TestContext, settings: Partial<Settings> = {}) {
  const db = new DatabaseSync(":memory:");
  t.onTestFinished(() => db.close());
  let now = Date.now();
  const policy = () =>
    allowance(db, { ...config, ...settings }, () => new Date(now));
  return { db, policy, advance: () => (now += 86400000) };
}
test("guest model restrictions and concurrency include retries and mixed funding", (t) => {
  const { policy, advance } = setup(t);
  const p = policy();
  assert.throws(() =>
    p.start("a", { ...guest, id: "a", modelId: "expensive" }),
  );
  const finish = p.start("a", { ...guest, id: "first" });
  assert.throws(() => p.start("a", { ...guest, id: "second" }));
  finish();
  p.start("a", { ...guest, id: "first" })();
  p.start("a", { ...guest, id: "second" })();
  p.start("a", {
    ...guest,
    id: "third",
    modelId: "premium",
    funding: { openrouter: "personal", exa: "guest" },
  })();
  assert.throws(() => p.start("a", { ...guest, id: "fourth" }));
  p.start("a", {
    ...guest,
    id: "fifth",
    funding: { openrouter: "personal", exa: "personal" },
  })();
  advance();
  p.start("a", { ...guest, id: "fourth" })();
});
test("pending reservations count globally, survive restart and deletion, and settle once", (t) => {
  const { policy, advance } = setup(t, { dailyUsd: 0.21 });
  let p = policy();
  const a = p.reserve("a", 0.19);
  assert.throws(() => p.reserve("b", 0.03));
  a.settle(0.008);
  a.settle(0);
  assert.throws(() => p.reserve("a", 0.193));
  p.reserve("a", 0.192);
  p = policy();
  assert.throws(() => p.reserve("b", 0.011));
  advance();
  assert.throws(() => p.reserve("a", 0.001));
  p.reserve("b", 0.2);
});
test("provider routing and generation bounds use only the remaining allowance", (t) => {
  const p = setup(t).policy();
  p.reserve("x", 0.19);
  const body = { model: defaultModel, messages: [], max_tokens: 999999 };
  const { hold, payload } = p.model("x", defaultModel, Object.freeze(body));
  assert.deepEqual(payload.provider.max_price, {
    prompt: 0.15,
    completion: 0.6,
    request: 0,
    image: 0,
  });
  const tokens = present(payload.max_tokens);
  assert.ok(tokens > 0 && (tokens * 0.6) / 1e6 <= 0.01);
  assert.throws(() => p.model("x", defaultModel, body));
  hold.settle(0.003);
  assert.throws(() => p.reserve("x", 0.008));
});
test("signing in or switching accounts does not reset browser allowance", (t) => {
  const p = setup(t).policy();
  const finish = p.start("browser", { ...guest, id: "a" });
  assert.throws(() => p.start("account", { ...guest, id: "b" }, "browser"));
  finish();
  p.start("account", { ...guest, id: "b" }, "browser")();
  p.start("account", { ...guest, id: "c" }, "browser")();
  assert.throws(() => p.start("browser", { ...guest, id: "d" }));
  assert.throws(() => p.start("different", { ...guest, id: "d" }, "browser"));
  p.start("account", { ...guest, id: "d" }, "other")();
  assert.throws(() => p.start("account", { ...guest, id: "e" }, "another"));
});
test("usage counts distinct guest cases, reflects shared reservations and resets at midnight UTC", (t) => {
  const { policy, advance } = setup(t, { dailyUsd: 0.2 });
  const p = policy();
  const state = { ...guest, id: "first" };
  p.start("a", state, "b")();
  p.start("a", state, "b")();
  assert.equal(p.usage("a", "b").remaining, 2);
  assert.equal(p.usage("other", "b").remaining, 2);
  assert.equal(p.usage("other").remaining, 3);
  assert.match(p.usage("a").resetAt, /T00:00:00.000Z$/);
  const hold = p.reserve("first", 0.2);
  assert.equal(p.usage("other").sponsored, false);
  hold.settle(0.01);
  assert.equal(p.usage("other").sponsored, true);
  advance();
  assert.equal(p.usage("a").remaining, 3);
});
test("a shared address limits concurrent and daily work independently of browser identity", (t) => {
  const { policy, advance } = setup(t);
  const p = policy();
  const release = p.start("a", { ...guest, id: "1" }, "a", "network");
  assert.throws(() => p.start("b", { ...guest, id: "2" }, "b", "network"));
  release();
  for (const id of ["2", "3"]) p.start(id, { ...guest, id }, id, "network")();
  assert.equal(p.usage("other", "other", "network").remaining, 0);
  assert.throws(() =>
    p.start("last", { ...guest, id: "4" }, "last", "network"),
  );
  p.start("new", { ...guest, id: "4" }, "new", "different")();
  advance();
  p.start("last", { ...guest, id: "4" }, "last", "network")();
});
test("only Render requests use forwarded client addresses, with normalized rotating identifiers", async (t) => {
  const { networkId, dailyNetwork } = await import("./network.ts");
  const request = requestMessage("GET");
  request.headers = {
    "x-forwarded-for": "192.0.2.4, 198.51.100.12, 203.0.113.1",
    "cf-connecting-ip": "198.51.100.12",
  };
  const key = (render: boolean) => networkId(request, render, "fixture");
  const first = key(true);
  assert.notEqual(first, key(false));
  assert.notEqual(
    dailyNetwork(first, "2026-12-01"),
    dailyNetwork(first, "2026-12-02"),
  );
  assert.ok(!first.includes("198.51.100.12"));
  request.headers["x-forwarded-for"] = "198.51.100.12, 203.0.113.1";
  assert.equal(first, key(true));
  request.headers["cf-connecting-ip"] = "198.51.100.13";
  request.headers["x-forwarded-for"] = "198.51.100.13, 203.0.113.1";
  assert.notEqual(first, key(true));
});
test("midnight changes the admission day but keeps in-flight network locks", async (t) => {
  const { networkId, dailyNetwork } = await import("./network.ts");
  const { policy, advance, db } = setup(t);
  const p = policy();
  const req = requestMessage("GET", "198.51.100.1");
  const earlier = networkId(req, false, "fixture");
  const release = p.start("first", { ...guest, id: "1" }, "first", earlier);
  advance();
  const later = networkId(req, false, "fixture");
  assert.throws(() =>
    p.start("second", { ...guest, id: "2" }, "second", later),
  );
  release();
  p.start("delayed", { ...guest, id: "3" }, "delayed", earlier)();
  assert.equal(p.usage("second", "second", later).remaining, 2);
  const rows = db
    .prepare(
      "SELECT owner,day FROM admissions WHERE owner LIKE 'daily-%' ORDER BY day",
    )
    .all();
  assert.equal(rows.length, 2);
  assert.notEqual(rows[0].owner, rows[1].owner);
  for (const row of rows) {
    assert.ok(typeof row.day === "string");
    assert.equal(row.owner, dailyNetwork(earlier, row.day));
  }
  assert.equal(
    db
      .prepare("SELECT count(*) AS n FROM admissions WHERE owner=?")
      .get(earlier)?.n,
    0,
  );
});
test("search charges distinguish denial, receipt and replay without another request", async (t) => {
  const { fundingPolicy } = await import("./providers.ts");
  const { tools } = await import("../adapters/pi/tools.ts");
  const { db, policy } = setup(t, { caseUsd: 0.008 });
  const state = caseState({
    ...guest,
    id: "fixture",
    provider: "openrouter",
    operations: {},
    events: [
      {
        id: "claim",
        type: "claim",
        title: "Airport open?",
        at: "2026-01-01T00:00:00.000Z",
      },
    ],
  });
  const auth = access(db, config);
  const browser = new AsyncLocalStorage<Browser>();
  const browserSession = present(auth.visit("", () => {}));
  let calls = 0;
  const funding = fundingPolicy(
    "fixture",
    config,
    auth,
    policy(),
    async () => {
      calls++;
      const res = Response.json({ results: [], costDollars: { total: 0.005 } });
      res.clone = () => {
        throw Error("duplicate parsing");
      };
      return res;
    },
    () => {},
    browser,
  );
  const account = browser.run(browserSession, () => funding.begin(state));
  const session = fixtureSession(state, {
    diagnostics: { ...fixtureDiagnostics, ...diagnostics },
    research: account.research(tmpdir()),
  });
  let fail = true;
  session.save = () => {
    if (fail && state.events.at(-1)?.status === "complete") {
      fail = false;
      throw Error("PRIVATE_MARKER");
    }
  };
  const tool = present(
    tools(investigator(session)).find((t) => t.name === "search"),
  );
  const search = (taskId: number) =>
    tool.execute(
      { query: "flight", parent: "claim", purpose: "lookup" },
      { taskId },
    );
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const first = await search(1);
  const replay = await search(1);
  assert.equal(state.events[1].cost, 0.005);
  assert.deepEqual(replay, first);
  assert.equal(log.mock.calls.length, 1);
  assert.doesNotMatch(
    JSON.stringify([log.mock.calls[0], replay]),
    /PRIVATE_MARKER/,
  );
  await search(2);
  assert.equal(calls, 1);
  assert.equal(state.events[2].cost, 0);
  assert.ok(!state.uncertain);
  assert.equal(state.events[1].cost, 0.005);
  state.operations[3] = { id: "e3" };
  state.events.push({
    id: "e3",
    type: "search",
    title: "Pending search",
    parent: "claim",
    at: "2026-01-01T00:00:00.000Z",
    query: "flight",
    status: "pending",
    cost: 0.007,
  });
  await search(3);
  assert.equal(state.uncertain, true);
  assert.equal(calls, 1);
  account.release();
});

test("failed guest admission leaves every identity's allowance intact", (t) => {
  const { db, policy } = setup(t);
  const p = policy();
  db.exec(`CREATE TRIGGER reject_second BEFORE INSERT ON admissions
 WHEN EXISTS (SELECT 1 FROM admissions WHERE investigation = NEW.investigation)
 BEGIN SELECT RAISE(ABORT,'write interrupted'); END;`);
  assert.throws(
    () => p.start("owner", { ...guest, id: "failed" }, "browser"),
    /write interrupted/,
  );
  assert.equal(p.usage("owner").remaining, 3);
  assert.equal(p.usage("browser").remaining, 3);
});

test("a rejected model request leaves its payload untouched", (t) => {
  const p = setup(t).policy();
  const request = { model: defaultModel, messages: [] };
  p.reserve("full", config.caseUsd);
  assert.throws(() => p.model("full", defaultModel, request));
  assert.deepEqual(request, { model: defaultModel, messages: [] });
});
