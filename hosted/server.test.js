import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start } from "./server.js";
import { defaultModel, routerModels } from "../local/catalog.js";
const env = {
  ARMILLARY_SECRET: "fictional",
  GUEST_ALLOWED_MODELS: defaultModel,
  GUEST_CASE_BUDGET_USD: "0.2",
  GUEST_DAILY_CASES: "3",
  GLOBAL_DAILY_BUDGET_USD: "10",
  EXA_API_KEY: "test-search",
  OPENROUTER_API_KEY: "test-model",
  RESEND_API_KEY: "test-email",
  RESEND_FROM: "armillary@example.test",
  PORT: "0",
};
async function site(
  t,
  request = () => {
    throw Error("unexpected outbound request");
  },
  benchmark = false,
) {
  const dir = await mkdtemp(join(tmpdir(), "arm-host-"));
  if (benchmark)
    await writeFile(
      join(dir, "averitec-dev.json"),
      JSON.stringify([
        { claim: "North Bay", label: "Supported", justification: "Fixture." },
      ]),
    );
  const server = await start({
    dir,
    env: { ...env, AVERITEC_DIR: benchmark ? dir : undefined },
    request,
    preview: true,
  });
  t.after(async () => {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  });
  const { origin } = server;
  async function browser() {
    let cookie = (await fetch(origin)).headers.get("set-cookie").split(";")[0];
    return async (path, body, props = {}) => {
      const r = await fetch(origin + "/api/" + path, {
        method: body ? "POST" : "GET",
        body: body && JSON.stringify(body),
        headers: {
          cookie,
          origin,
          "content-type": "application/json",
          ...props,
        },
      });
      if (r.headers.has("set-cookie"))
        cookie = r.headers.get("set-cookie").split(";")[0];
      return r;
    };
  }
  return { browser, origin, dir };
}
test("separate libraries, no client secrets, no cross-origin writes, no local login", async (t) => {
  const { browser, origin } = await site(t);
  const a = await browser(),
    b = await browser();
  const config = await (await a("config")).json();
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
  const { id } = await response.json();
  assert.ok((await a("cases/" + id)).ok);
  assert.equal((await b("cases/" + id)).status, 404);
  assert.deepEqual((await (await b("config")).json()).cases, []);
  assert.equal((await b("cases/" + id, { action: "resume" })).status, 404);
});
test("hosted funding is explicit, checked on server and never silently switched", async (t) => {
  const { browser } = await site(t);
  const a = await browser();
  const funding = { openrouter: "guest", exa: "guest" };
  const input = {
    text: "Airport",
    provider: "openrouter",
    modelId: routerModels.at(-1).id,
    funding,
  };
  assert.equal((await a("cases", input)).status, 400);
  assert.equal(
    (await a("cases", { ...input, provider: "chatgpt" })).status,
    400,
  );
  funding.openrouter = "personal";
  assert.equal((await a("cases", input)).status, 400);
  assert.ok(
    (await a("keys", { provider: "openrouter", key: "private-test" })).ok,
  );
  const config = await (await a("config")).json();
  assert.equal(config.hosted.connected.openrouter, true);
  assert.doesNotMatch(JSON.stringify(config), /private-test/);
  assert.ok((await a("keys", { provider: "openrouter", key: null })).ok);
  assert.equal((await a("cases", input)).status, 400);
});
test("paid model dispatch uses capped request and reconciles the actual receipt", async (t) => {
  let called;
  const { browser } = await site(t, async (url, init) => {
    const body = JSON.parse(init.body);
    called = { body, key: new Headers(init.headers).get("Authorization") };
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
  const result = await a("cases", {
    text: "Airport",
    provider: "openrouter",
    modelId: defaultModel,
    funding: { openrouter: "guest", exa: "guest" },
  });
  assert.equal(result.status, 201);
  const { id } = await result.json();
  const body = await (await a("cases/" + id + "/events")).text();
  assert.equal(called?.key, "Bearer test-model");
  assert.equal(called.body.provider.max_price.prompt, 0.15);
  assert.match(body, /"modelCost":0.003/);
  assert.doesNotMatch(body, /test-model/);
});
test("hosted email sign-in rotates the browser, restores accounts and keeps guest cases separate", async (t) => {
  let token;
  const { browser } = await site(t, async (url, { body }) => {
    assert.equal(url, "https://api.resend.com/emails");
    token = JSON.parse(body).text.split("#sign-in=")[1];
    return Response.json({ id: "sent" });
  });
  const a = await browser(),
    b = await browser();
  const guest = await (await a("cases", { provider: "airport" })).json();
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
  const config = await (await b("config")).json();
  assert.equal(config.hosted.email, email);
  assert.equal(config.hosted.connected.exa, true);
});
test("optional evaluation reveals the matching reference only after completion", async (t) => {
  const { browser } = await site(t, undefined, true);
  const a = await browser();
  const res = await a("averitec");
  assert.equal(res.status, 200);
  const draft = await res.json();
  assert.equal(draft.label, undefined);
  const { id } = await (await a("cases", { provider: "airport" })).json();
  assert.equal((await a("cases/" + id + "/reference")).status, 404);
});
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
  assert.equal((await (await b("config")).json()).hosted.connected.exa, false);
});

test("a picker and comparisons use the same startup dataset", async (t) => {
  const { browser, dir } = await site(t, undefined, true);
  await writeFile(join(dir, "averitec-dev.json"), "[]");
  const a = await browser();
  assert.equal((await (await a("averitec")).json()).claim, "North Bay");
});
test("API activity refreshes the cookie and delayed writes lose authority at logout", async (t) => {
  const { browser, origin } = await site(t);
  const a = await browser();
  const config = await a("config");
  const cookie = config.headers.get("set-cookie").split(";")[0];
  const options = {
    method: "POST",
    headers: { cookie, origin, "content-type": "application/json" },
  };
  const { request } = await import("node:http");
  const { promise, resolve, reject } = Promise.withResolvers();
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
  const { library } = await import("../local/library.js");
  const dir = await mkdtemp(join(tmpdir(), "quota-intake-"));
  let uploads = 0;
  const app = library({
    dir,
    hosted: {
      begin() {
        throw Error("denied");
      },
    },
    research: () => ({
      upload() {
        uploads++;
        throw Error("parsed");
      },
    }),
  });
  t.after(async () => {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });
  await assert.rejects(
    app.create({
      provider: "openrouter",
      text: "Airport",
      files: [{ name: "log.pdf" }],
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
    assert.doesNotMatch((await response.json()).error, /limit|running/i);
  }
});
