import type { TestContext } from "vitest";
import { z } from "zod";
import { fixtureResearch } from "../checks/fixtures/cases.ts";
import {
  caseBody,
  configBody,
  requestJSON,
  responseJSON,
} from "../checks/fixtures/http.ts";
import { present } from "../checks/fixtures/present.ts";

const routerBody = z.looseObject({
  provider: z.object({ max_price: z.object({ prompt: z.number() }) }),
});
const hostedConfig = configBody.extend({
  hosted: z.looseObject({
    connected: z.object({ openrouter: z.boolean(), exa: z.boolean() }),
    email: z.string().nullish(),
    accounts: z.boolean(),
    usage: z.object({
      remaining: z.number(),
      resetAt: z.string(),
      sponsored: z.boolean(),
    }),
    storageLow: z.boolean().optional(),
  }),
});
async function readConfig(response: Response) {
  return hostedConfig.parse(await responseJSON(response));
}
async function readCase(response: Response) {
  return caseBody.parse(await responseJSON(response));
}
function sessionCookie(response: Response) {
  return present(response.headers.get("set-cookie")).split(";")[0];
}
import { test, vi } from "vitest";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start } from "./server.ts";
import { defaultModel, routerModels } from "../adapters/openrouter/catalog.ts";
const env = {
  ARMILLARY_SECRET: "fictional",
  GUEST_ALLOWED_MODELS: defaultModel,
  GUEST_CASE_BUDGET_USD: "0.2",
  GUEST_DAILY_CASES: "3",
  GLOBAL_DAILY_BUDGET_USD: "10",
  ARMILLARY_EXA_API_KEY: "test-search",
  ARMILLARY_OPENROUTER_API_KEY: "test-model",
  RESEND_API_KEY: "test-email",
  RESEND_FROM: "armillary@example.test",
  PORT: "0",
};
async function site(
  t: TestContext,
  request: typeof fetch = () => {
    throw Error("unexpected outbound request");
  },
  overrides: NodeJS.ProcessEnv = {},
  options: Partial<Parameters<typeof start>[0]> = {},
) {
  const dir = await mkdtemp(join(tmpdir(), "arm-host-"));
  const server = await start({
    dir,
    env: { ...env, ...overrides },
    request,
    preview: true,
    ...options,
  });
  t.onTestFinished(async () => {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  });
  const { origin } = server;
  async function browser() {
    let cookie = sessionCookie(await fetch(origin));
    return async (
      path: string,
      body?: object,
      props: Record<string, string> = {},
    ) => {
      const r = await fetch(origin + "/api/" + path, {
        method: body ? "POST" : "GET",
        body: body === undefined ? undefined : JSON.stringify(body),
        headers: {
          cookie,
          origin,
          "content-type": "application/json",
          ...props,
        },
      });
      if (r.headers.has("set-cookie")) cookie = sessionCookie(r);
      return r;
    };
  }
  return { browser, origin, dir };
}
test("separate libraries, no client secrets, no cross-origin writes, no local login", async (t) => {
  const { browser, origin } = await site(t);
  const a = await browser(),
    b = await browser();
  const config = await readConfig(await a("config"));
  assert.deepEqual(
    config.providers.map((p) => p.id),
    ["airport", "openrouter"],
  );
  assert.deepEqual(config.providers[1].models, [defaultModel]);
  assert.doesNotMatch(JSON.stringify(config), /test-model|test-search/);
  assert.equal(
    (
      await a(
        "cases",
        { provider: "airport" },
        { origin: "https://wrong.example" },
      )
    ).status,
    403,
  );
  assert.equal((await fetch(origin + "/auth/chatgpt")).ok, false);
  const response = await a("cases", { provider: "airport" });
  assert.equal(response.status, 201);
  const { id } = await readCase(response);
  assert.ok((await a("cases/" + id)).ok);
  assert.equal((await b("cases/" + id)).status, 404);
  assert.deepEqual((await readConfig(await b("config"))).cases, []);
  assert.equal((await b("cases/" + id, { action: "resume" })).status, 404);
});
test("hosted funding is explicit, checked on server and never silently switched", async (t) => {
  const { browser } = await site(t);
  const a = await browser();
  const funding = { openrouter: "guest", exa: "guest" };
  const input = {
    text: "Airport",
    provider: "openrouter",
    modelId: present(routerModels.at(-1)).id,
    funding,
  };
  assert.equal((await a("cases", input)).status, 400);
  assert.equal(
    (await a("cases", { ...input, provider: "chatgpt" })).status,
    400,
  );
  assert.equal((await a("router", {})).status, 404);
  funding.openrouter = "personal";
  assert.equal((await a("cases", input)).status, 400);
  assert.ok(
    (await a("keys", { provider: "openrouter", key: "private-test" })).ok,
  );
  const config = await readConfig(await a("config"));
  assert.equal(config.hosted.connected.openrouter, true);
  assert.doesNotMatch(JSON.stringify(config), /private-test/);
  assert.ok((await a("keys", { provider: "openrouter", key: null })).ok);
  assert.equal((await a("cases", input)).status, 400);
});
for (const fail of [false, true])
  test(
    fail
      ? "a failed model settlement logs safely and retains the hold"
      : "paid model dispatch uses capped request and reconciles the actual receipt",
    async (t) => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const calls: { body: z.infer<typeof routerBody>; key: string | null }[] =
        [];
      const { browser, dir } = await site(t, async (url, init) => {
        const body = routerBody.parse(requestJSON(init));
        calls.push({
          body,
          key: new Headers(init?.headers).get("Authorization"),
        });
        const chunk = {
          model: defaultModel,
          object: "chat.completion.chunk",
          choices: [
            {
              index: 0,
              delta: { role: "assistant", content: "No evidence" },
              finish_reason: "stop",
            },
          ],
          usage: {
            is_byok: false,
            prompt_tokens: 45,
            completion_tokens: 28,
            total_tokens: 73,
            cost: 0.003,
          },
        };
        return new Response(
          "data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n",
          { headers: { "content-type": "text/event-stream" } },
        );
      });
      const a = await browser();
      const { DatabaseSync } = await import("node:sqlite");
      const db = new DatabaseSync(join(dir, "hosted.sqlite"));
      if (fail)
        db.exec(
          "CREATE TRIGGER fail BEFORE UPDATE ON charges BEGIN SELECT RAISE(FAIL,'PRIVATE_MARKER'); END",
        );
      const result = await a("cases", {
        text: "Airport",
        provider: "openrouter",
        modelId: defaultModel,
        funding: { openrouter: "guest", exa: "guest" },
      });
      assert.equal(result.status, 201);
      const { id } = await readCase(result);
      const body = await (await a("cases/" + id + "/events")).text();
      const called = present(calls[0]);
      assert.equal(called.key, "Bearer test-model");
      assert.equal(called.body.provider.max_price.prompt, 0.15);
      assert.match(body, /"modelCost":0.003/);
      assert.doesNotMatch(body, /test-model/);
      const amount = db.prepare("select amount from charges").get()?.amount;
      db.close();
      if (fail) {
        assert.ok(typeof amount === "number" && amount > 3000000);
        assert.equal(log.mock.calls.length, 1);
        assert.match(log.mock.calls[0][0], /model_settlement/);
        assert.doesNotMatch(log.mock.calls[0][0], /PRIVATE_MARKER/);
      } else assert.equal(amount, 3000000);
    },
  );
test("hosted email sign-in rotates the browser, restores accounts and keeps guest cases separate", async (t) => {
  let token: string | undefined;
  const { browser } = await site(t, async (url, init) => {
    assert.equal(url, "https://api.resend.com/emails");
    token = z
      .object({ text: z.string() })
      .parse(requestJSON(init))
      .text.split("#sign-in=")[1];
    return Response.json({ id: "sent" });
  });
  const a = await browser(),
    b = await browser();
  const guest = await readCase(await a("cases", { provider: "airport" }));
  const email = "reader@example.test";
  assert.equal((await a("email", { email })).status, 204);
  assert.equal((await b("sign-in", { token })).status, 400);
  assert.equal((await a("sign-in", { token })).status, 204);
  assert.equal((await a("cases/" + guest.id)).status, 404);
  assert.equal(
    (await a("keys", { provider: "exa", key: "fictional-exa" })).status,
    204,
  );
  assert.equal((await a("sign-out", {})).status, 204);
  await b("email", { email });
  await b("sign-in", { token });
  const config = await readConfig(await b("config"));
  assert.equal(config.hosted.email, email);
  assert.equal(config.hosted.connected.exa, true);
});
for (const sampleId of [
  "factck-2",
  "averitec-0",
  "druid-42",
  "multifc-dev-example-1",
]) {
  test("hosted evaluation accepts blind sample " + sampleId, async (t) => {
    const { browser } = await site(
      t,
      async () => new Response(null, { status: 403 }),
    );
    const client = await browser();
    const res = await client("cases", {
      provider: "openrouter",
      text: "North Bay",
      sampleId,
      funding: { openrouter: "guest", exa: "guest" },
    });
    assert.ok(res.ok);
    assert.equal((await readCase(res)).sampleId, sampleId);
  });
}
test("stale tabs cannot change a different session's credentials", async (t) => {
  const { browser } = await site(t);
  const a = await browser(),
    b = await browser();
  const marker = (await a("config")).headers.get("X-Armillary-Session");
  assert.ok(marker);
  assert.equal(
    (
      await b(
        "keys",
        { provider: "exa", key: "fixture" },
        { "X-Armillary-Session": marker },
      )
    ).status,
    403,
  );
  assert.equal(
    (await readConfig(await b("config"))).hosted.connected.exa,
    false,
  );
});

test("API activity refreshes the cookie and delayed writes lose authority at logout", async (t) => {
  const { browser, origin } = await site(t);
  const a = await browser();
  const config = await a("config");
  const cookie = sessionCookie(config);
  const options = {
    method: "POST",
    headers: { cookie, origin, "content-type": "application/json" },
  };
  const { request } = await import("node:http");
  const { promise, resolve, reject } = Promise.withResolvers<
    number | undefined
  >();
  const pending = request(origin + "/api/keys", options, (res) => {
    res.resume();
    resolve(res.statusCode);
  });
  pending.on("error", reject);
  pending.write('{"provider":"exa",');
  const logout = await fetch(origin + "/api/sign-out", {
    ...options,
    body: "{}",
  });
  assert.equal(logout.status, 204);
  pending.end('"key":"unwanted"}');
  assert.equal(await promise, 403);
  assert.match(config.headers.get("set-cookie") ?? "", /Max-Age=2592000/);
});
test("an exhausted guest cannot start upload processing", async (t) => {
  const { openCases } = await import("../adapters/workspace.ts");
  const dir = await mkdtemp(join(tmpdir(), "quota-intake-"));
  let uploads = 0;
  const app = openCases({
    dir,
    hosted: {
      checkSession() {},
      onIdle() {},
      begin() {
        throw Error("denied");
      },
    },
    research: () =>
      fixtureResearch({
        upload() {
          uploads++;
          throw Error("parsed");
        },
      }),
  });
  t.onTestFinished(async () => {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });
  await assert.rejects(
    app.create({
      provider: "openrouter",
      text: "Airport",
      files: [{ name: "log.pdf", type: "application/pdf", data: "!" }],
    }),
    /denied/,
  );
  assert.equal(uploads, 0);
});
test("a failed upload releases its unused admission", async (t) => {
  const { browser } = await site(t);
  const a = await browser();
  const input = {
    provider: "openrouter",
    text: "Airport",
    funding: { openrouter: "guest", exa: "guest" },
    files: [{ name: "empty.pdf", type: "application/pdf", data: "!" }],
  };
  for (let i = 0; i <= Number(env.GUEST_DAILY_CASES); i++) {
    const response = await a("cases", input);
    assert.equal(response.status, 400);
    assert.doesNotMatch(
      z.object({ error: z.string() }).parse(await responseJSON(response)).error,
      /limit|running/i,
    );
  }
});
test("guest-only installations have no sign-in endpoints and support the airport without spending credits", async (t) => {
  const { browser } = await site(t, undefined, {
    RESEND_API_KEY: undefined,
    RESEND_FROM: undefined,
  });
  const a = await browser();
  assert.equal((await a("email", { email: "guest@example.test" })).status, 404);
  assert.equal((await a("sign-in", { token: "invalid" })).status, 404);
  const { id } = await readCase(await a("cases", { provider: "airport" }));
  await (await a("cases/" + id + "/events")).text();
  const { hosted } = await readConfig(await a("config"));
  assert.equal(hosted.accounts, false);
  assert.equal(hosted.usage.remaining, 3);
  assert.ok(Date.parse(hosted.usage.resetAt) > Date.now());
  assert.equal(hosted.usage.sponsored, true);
});
test("bulk export keeps original files and importable JSON within the current library", async (t) => {
  const { browser } = await site(t);
  const a = await browser(),
    b = await browser();
  const ids = [];
  for (let i = 0; i < 2; i++) {
    const { id } = await readCase(await a("cases", { provider: "airport" }));
    ids.push(id);
    await (await a("cases/" + id + "/events")).text();
  }
  const zip = await a("cases/export");
  assert.equal(zip.headers.get("content-type"), "application/zip");
  const data = Buffer.from(await zip.arrayBuffer());
  assert.equal(data.readUInt32LE(), 0x04034b50);
  for (const id of ids) {
    assert.ok(data.includes(id + "/case.json"));
    assert.ok(data.includes(id + "/originals/"));
  }
  assert.ok(!data.includes("sqlite"));
  const other = Buffer.from(await (await b("cases/export")).arrayBuffer());
  assert.ok(!other.includes(ids[0]));
});
test("the disk reserve blocks new runs while keeping downloads, deletion and health available", async (t) => {
  let freeBytes = 100 * 1024 * 1024;
  const { browser, origin } = await site(
    t,
    undefined,
    {},
    { space: () => freeBytes },
  );
  const a = await browser();
  const { id } = await readCase(await a("cases", { provider: "airport" }));
  await (await a("cases/" + id + "/events")).text();
  freeBytes--;
  const usage = (await readConfig(await a("config"))).hosted;
  assert.equal(usage.storageLow, true);
  assert.equal((await a("cases", { provider: "airport" })).status, 507);
  assert.equal(
    (await a("cases/" + id, { action: "message", text: "Why?" })).status,
    507,
  );
  assert.equal((await a("cases/export")).status, 200);
  assert.equal(
    z
      .object({ storageLow: z.boolean() })
      .parse(await responseJSON(await fetch(origin + "/healthz"))).storageLow,
    true,
  );
  const cookie = sessionCookie(await a("config"));
  assert.equal(
    (
      await fetch(origin + "/api/cases/" + id, {
        method: "DELETE",
        headers: { cookie, origin },
      })
    ).status,
    204,
  );
});
test("new guest cookies on one address cannot reset sponsorship using forged forwarding headers", async (t) => {
  const { browser } = await site(
    t,
    async () => new Response(null, { status: 403 }),
  );
  const a = await browser(),
    b = await browser();
  const result = await a(
    "cases",
    {
      provider: "openrouter",
      text: "Airport",
      funding: { openrouter: "guest", exa: "guest" },
    },
    { "x-forwarded-for": "192.0.2.1" },
  );
  const { id } = await readCase(result);
  await (await a("cases/" + id + "/events")).text();
  const config = await readConfig(
    await b("config", undefined, { "x-forwarded-for": "192.0.2.2" }),
  );
  assert.equal(config.hosted.usage.remaining, 2);
  assert.equal(config.cases.length, 0);
});
test("hosted startup never borrows unscoped provider credentials", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "no-shared-"));
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const tryStart = async () => {
    const app = await start({
      dir,
      preview: true,
      env: {
        ...env,
        ARMILLARY_OPENROUTER_API_KEY: undefined,
        ARMILLARY_EXA_API_KEY: undefined,
        OPENROUTER_API_KEY: "another-project",
        EXA_API_KEY: "another-project",
      },
    });
    await app.close();
  };
  await assert.rejects(tryStart);
});
test("low space prevents new libraries and credentials but still permits disconnect", async (t) => {
  const { readdir } = await import("node:fs/promises");
  let bytes = 200 * 1024 * 1024;
  const { browser, dir } = await site(t, undefined, {}, { space: () => bytes });
  const a = await browser();
  assert.ok((await a("keys", { provider: "exa", key: "fictional" })).ok);
  bytes = 0;
  const b = await browser();
  assert.deepEqual((await readConfig(await b("config"))).cases, []);
  assert.deepEqual(await responseJSON(await b("cases")), []);
  assert.equal((await readdir(dir)).includes("libraries"), false);
  assert.equal(
    (await b("keys", { provider: "exa", key: "fictional" })).status,
    507,
  );
  assert.equal(
    (await b("keys", { provider: "openrouter", key: "fictional" })).status,
    507,
  );
  assert.equal((await a("keys", { provider: "exa", key: null })).status, 204);
});

test("share images use the hosted origin and are public, with no library cookie", async (t) => {
  const { origin } = await site(t);
  const html = await (await fetch(origin)).text();
  assert.ok(html.includes('property="og:url" content="' + origin + '/"'));
  const tagline = "Observable AI fact checking";
  assert.ok(html.includes(`property="og:description" content="${tagline}"`));
  assert.ok(html.includes(`name="description" content="${tagline}"`));
  assert.ok(
    html.includes('property="og:image" content="' + origin + '/share.png"'),
  );
  for (const path of ["/touch.png", "/share.png"]) {
    const response = await fetch(origin + path);
    assert.equal(response.headers.get("content-type"), "image/png");
    assert.equal(response.headers.get("set-cookie"), null);
    if (path === "/share.png") {
      const png = Buffer.from(await response.arrayBuffer());
      const width = png.readUInt32BE(16);
      const height = png.readUInt32BE(20);
      assert.ok(html.includes(`property="og:image:width" content="${width}"`));
      assert.ok(
        html.includes(`property="og:image:height" content="${height}"`),
      );
    }
  }
});
test("public assets revalidate without caching the session or the API", async (t) => {
  const { origin, browser } = await site(t);
  const page = await fetch(origin);
  assert.equal(page.headers.get("cache-control"), "no-store");
  const asset = await fetch(origin + "/app.js");
  assert.equal(asset.headers.get("cache-control"), "public, no-cache");
  assert.ok(asset.headers.get("etag"));
  assert.equal(
    (
      await fetch(origin + "/app.js", {
        headers: { "If-None-Match": present(asset.headers.get("etag")) },
      })
    ).status,
    304,
  );
  assert.equal(
    (await (await browser())("config")).headers.get("cache-control"),
    "no-store",
  );
});
test("expiry removes guest cases and saved keys but preserves refreshed guests", async (t) => {
  let now = Date.now();
  const { browser, dir, origin } = await site(
    t,
    undefined,
    {},
    { clock: () => now },
  );
  const gone = await browser(),
    active = await browser();
  for (const client of [gone, active]) {
    await client("keys", { provider: "exa", key: "fixture" });
    const { id } = await readCase(
      await client("cases", { provider: "airport" }),
    );
    // Busy libraries are deliberately deferred. Advance time only after the
    // fictional investigation has finished and the stream has closed.
    await (await client("cases/" + id + "/events")).text();
  }
  now += 86400000;
  await active("config");
  now += 29 * 86400000;
  await fetch(origin + "/healthz");
  const { readdir } = await import("node:fs/promises");
  assert.equal((await readdir(join(dir, "libraries"))).length, 1);
  assert.equal((await gone("config")).status, 403);
  assert.equal(
    (await readConfig(await active("config"))).hosted.connected.exa,
    true,
  );
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(join(dir, "hosted.sqlite"));
  try {
    assert.equal(db.prepare("SELECT count(*) n FROM connections").get()?.n, 1);
  } finally {
    db.close();
  }
});
test("configuration lists titles without loading graphs, the library includes graphs", async (t) => {
  const { browser } = await site(t);
  const client = await browser();
  const { id } = await readCase(await client("cases", { provider: "airport" }));
  await (await client("cases/" + id + "/events")).text();
  const config = await readConfig(await client("config"));
  assert.equal(config.cases[0].id, id);
  assert.ok(!("graph" in config.cases[0]));
  const rows = z
    .array(z.object({ graph: z.array(z.unknown()) }))
    .parse(await responseJSON(await client("cases")));
  assert.ok(rows[0].graph.length);
});

test("model authentication failure reaches the saved case without raw OpenRouter content", async (t) => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { browser } = await site(t, async () =>
    Response.json({ error: { message: "PRIVATE_MARKER" } }, { status: 401 }),
  );
  const a = await browser();
  const { id } = await readCase(
    await a("cases", {
      provider: "openrouter",
      text: "Airport",
      funding: { openrouter: "guest", exa: "guest" },
    }),
  );
  const stream = await (await a("cases/" + id + "/events")).text();
  const state = caseBody
    .extend({
      failure: z
        .object({ code: z.string(), stage: z.string(), recovery: z.string() })
        .optional(),
    })
    .parse(await responseJSON(await a("cases/" + id)));
  assert.equal(state.failure?.code, "provider_auth");
  assert.equal(state.failure?.stage, "model");
  assert.equal(state.failure?.recovery, "wait");
  assert.doesNotMatch(
    JSON.stringify([stream, state, log.mock.calls]),
    /PRIVATE_MARKER/,
  );
});

test("hosted health reports the searchable public index size without claim text", async (t) => {
  const { importChecks } = await import("../adapters/sqlite/claim-checks.ts");
  const dir = await mkdtemp(join(tmpdir(), "published-"));
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "published.sqlite");
  const row = {
    "@type": "ClaimReview",
    url: "https://example.org/fictional",
    claimReviewed: "North Bay airport reopened.",
  };
  importChecks(path, [row, row]);
  const { origin } = await site(t, undefined, { ARMILLARY_CLAIM_INDEX: path });
  const status = await (await fetch(origin + "/healthz")).json();
  assert.deepEqual(status, { ok: true, storageLow: false, publishedChecks: 1 });
});
