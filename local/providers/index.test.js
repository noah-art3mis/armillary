import { EventEmitter } from "node:events";
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, stat, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { generateKeyPair, SignJWT } from "jose";
import { createProviders } from "./index.js";
const origin = "http://127.0.0.1:10944";
async function scratch(t, env = {}) {
  const dir = await mkdtemp(join(tmpdir(), "provider-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return { dir, origin, env };
}
test("ChatGPT cannot silently bill an API key and an unconfigured router stays offline", async (t) => {
  const config = await scratch(t, { OPENAI_API_KEY: "private" });
  const p = await createProviders(config);
  assert.deepEqual(
    (await p.options()).map((o) => [o.id, o.available]),
    [
      ["openrouter", false],
      ["chatgpt", false],
    ],
  );
  await assert.rejects(p.connect("chatgpt"), /ChatGPT/);
  await assert.rejects(p.connect("openrouter"), /OPENROUTER_API_KEY/);
  const connected = await createProviders({
    ...config,
    env: { OPENROUTER_API_KEY: "private" },
  });
  const { models, model } = await connected.connect("openrouter");
  assert.deepEqual(model, {
    provider: "openrouter",
    modelId: "deepseek/deepseek-v4.1-flash",
  });
  assert.ok(models.getModel(model.provider, model.modelId));
  assert.equal((await models.getAuth("openrouter")).auth.apiKey, "private");
  assert.equal((await connected.options())[0].available, true);
  assert.doesNotMatch(JSON.stringify(await connected.options()), /private/);
});

async function route(p, url, site = "same-origin") {
  const res = Object.assign(new EventEmitter(), {
    writeHead(status, headers) {
      Object.assign(this, { status, headers });
    },
    end(body) {
      this.body = body;
    },
  });
  const handled = await p.authorize(
    { method: "GET", url, headers: { "sec-fetch-site": site } },
    res,
  );
  assert.ok(handled);
  return res;
}

test("only a validated ChatGPT plan connection survives reopen, never API credentials", async (t) => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const config = await scratch(t);
  let auth;
  let nonce;
  let subject = "fictional-user";
  let scope = "chatgpt.tokens.use.direct";
  let requests = 0;
  config.keys = publicKey;
  config.exchange = async (url, request) => {
    requests++;
    const data = request.body;
    assert.equal(data.get("client_id"), "issued");
    assert.equal(data.get("redirect_uri"), origin + "/auth/callback");
    assert.ok(data.get("code_verifier"));
    const id_token = await new SignJWT({ nonce })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuer("https://auth.openai.com")
      .setAudience("issued")
      .setSubject(subject)
      .setExpirationTime("10m")
      .sign(privateKey);
    return Response.json({
      access_token: "private-access",
      refresh_token: "private-refresh",
      expires_in: 3600,
      id_token,
      scope,
    });
  };
  const p = await createProviders(config);
  assert.equal((await route(p, "/auth/chatgpt", "cross-site")).status, 403);
  async function start(app = p) {
    auth = new URL((await route(app, "/auth/chatgpt")).headers.Location);
    assert.equal(auth.origin, "https://auth.openai.com");
    nonce = auth.searchParams.get("nonce");
    assert.ok(nonce);
    assert.ok(auth.searchParams.get("code_challenge"));
    return auth.searchParams;
  }
  async function finish(app = p) {
    return route(
      app,
      "/auth/callback?code=secret&client_id=issued&state=" +
        auth.searchParams.get("state"),
      "cross-site",
    );
  }
  const first = await start();
  assert.equal(first.get("agent_name_hint"), "Armillary");
  assert.equal(first.get("client_id"), "dynamic_agent_client");
  assert.equal(
    (await route(p, "/auth/callback?code=x&state=wrong")).status,
    400,
  );
  assert.equal(requests, 0);
  await start();
  nonce = "mismatch";
  assert.equal((await finish()).status, 400);
  await assert.rejects(p.connect("chatgpt"));
  await start();
  scope = "openid";
  assert.equal((await finish()).status, 400);
  await assert.rejects(p.connect("chatgpt"));
  scope = "chatgpt.tokens.use.direct";
  await start();
  assert.equal((await finish()).status, 303);
  assert.equal((await finish()).status, 400);
  const reopened = await createProviders(config);
  const { models, model } = await reopened.connect("chatgpt");
  assert.equal(model.provider, "openai");
  let payload;
  const call = await models.completeSimple(
    models.getModel(model.provider, model.modelId),
    {
      systemPrompt: "Review the bulletin",
      tools: [
        {
          name: "read_document",
          description: "Read bulletin",
          parameters: { type: "object", properties: {} },
        },
      ],
      messages: [{ role: "user", content: "airport", timestamp: Date.now() }],
    },
    {
      fetch: async (url, options) => {
        payload = JSON.parse(options.body);
        return new Response("Access denied", { status: 403 });
      },
    },
  );
  assert.equal(call.stopReason, "error");
  assert.equal(payload.store, false);
  assert.equal(payload.stream, true);
  assert.equal(payload.max_output_tokens, undefined);
  assert.ok(payload.input.some((item) => item.type === "additional_tools"));
  assert.equal((await models.getAuth("openai")).auth.apiKey, "private-access");
  assert.equal((await stat(join(config.dir, "chatgpt.json"))).mode & 0o077, 0);
  const again = await start(reopened);
  assert.equal(again.get("client_id"), "issued");
  assert.equal(again.has("agent_name_hint"), false);
  assert.ok(again.get("id_token_hint"));
  assert.equal(again.get("ext_agent_host_id"), first.get("ext_agent_host_id"));
  subject = "different-user";
  const error = await finish(reopened);
  assert.equal(error.status, 400);
  assert.doesNotMatch(JSON.stringify(error), /private|secret/);
  const tokenPath = join(config.dir, "chatgpt.json");
  const saved = JSON.parse(await readFile(tokenPath));
  await writeFile(tokenPath, JSON.stringify({ ...saved, expires: 0 }));
  t.mock.method(globalThis, "fetch", async (url, { body }) => {
    assert.equal(body.get("grant_type"), "refresh_token");
    assert.equal(body.get("refresh_token"), "private-refresh");
    return Response.json({
      access_token: "rotated",
      refresh_token: "new",
      scope,
      expires_in: 3600,
    });
  });
  const next = await (await createProviders(config)).connect("chatgpt");
  assert.equal((await next.models.getAuth("openai")).auth.apiKey, "rotated");
  assert.equal(JSON.parse(await readFile(tokenPath)).subject, "fictional-user");
});
test("separate intake reads an image once and reports attributed observations and actual router spend", async (t) => {
  const config = await scratch(t, { OPENROUTER_API_KEY: "fixture" });
  const service = await createProviders(config);
  const session = await service.connect("openrouter");
  const requests = [];
  let billing = "receipt";
  let answer = JSON.stringify({
    regions: [
      {
        location: "caption",
        text: "Airport closed",
        description: "",
        uncertainty: "Date cropped",
      },
      {
        location: "top",
        text: "",
        description: "Empty hall",
        uncertainty: "Location unknown",
      },
    ],
  });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push(JSON.parse(options.body));
    const item = {
      id: "capture",
      model: "deepseek/deepseek-v4.1-flash",
      object: "chat.completion.chunk",
      choices: [
        {
          index: 0,
          delta: { role: "assistant", content: answer },
          finish_reason: "stop",
        },
      ],
      usage: {
        prompt_tokens: 45,
        completion_tokens: 28,
        total_tokens: 73,
        is_byok: false,
        cost: 0.003,
      },
    };
    if (billing === "missing") delete item.usage;
    if (billing === "estimate") delete item.usage.cost;
    return new Response(
      "data: " + JSON.stringify(item) + "\n\ndata: [DONE]\n\n",
      { headers: { "Content-Type": "text/event-stream" } },
    );
  });
  const image = { name: "do not trust.jpg", type: "image/jpeg", data: "eA==" };
  const result = await session.interpret(image, {});
  assert.equal(result.text, "Airport closed");
  assert.deepEqual(result.regions, JSON.parse(answer).regions);
  assert.match(result.observations.join(" "), /top.*Empty hall/);
  assert.match(result.observations.join(" "), /Date cropped/);
  assert.equal(result.cost, 0.003);
  assert.equal(result.usage.input, 45);
  assert.equal(requests.length, 1);
  assert.match(JSON.stringify(requests[0]), /data:image\/jpeg;base64,eA==/);
  assert.doesNotMatch(JSON.stringify(requests[0]), /do not trust/);
  const instructions = requests[0].messages[0].content;
  for (const tag of ["role", "task", "output", "check"])
    assert.ok(instructions.includes("<" + tag + ">"));
  assert.doesNotMatch(instructions, /eA==/);
  billing = "missing";
  const unpriced = await session.interpret(image);
  assert.equal(unpriced.text, result.text);
  assert.deepEqual(unpriced.observations, result.observations);
  assert.equal(unpriced.uncertain, true);
  assert.equal(unpriced.cost, undefined);
  billing = "estimate";
  const estimated = await session.interpret(image);
  assert.ok(estimated.cost > 0);
  assert.ok(!estimated.uncertain);
  billing = "receipt";
  answer = "Not JSON";
  await assert.rejects(session.interpret(image, {}), { cost: 0.003 });
});

test("an expired first grant retains the issued registration across restart without granting access", async (t) => {
  const config = await scratch(t);
  config.exchange = async () =>
    Response.json({ error: "invalid_grant" }, { status: 400 });
  const app = await createProviders(config);
  const state = new URL(
    (await route(app, "/auth/chatgpt")).headers.Location,
  ).searchParams.get("state");
  assert.equal(
    (await route(app, "/auth/callback?code=x&client_id=issued&state=" + state))
      .status,
    400,
  );
  const reopened = await createProviders(config);
  await assert.rejects(reopened.connect("chatgpt"));
  const retry = new URL(
    (await route(reopened, "/auth/chatgpt")).headers.Location,
  ).searchParams;
  assert.equal(retry.get("client_id"), "issued");
  assert.equal(retry.has("agent_name_hint"), false);
  assert.equal(retry.has("id_token_hint"), false);
  assert.notEqual(retry.get("state"), state);
});

test("leaving a stalled callback cancels the exchange", async (t) => {
  const config = await scratch(t);
  const entered = Promise.withResolvers();
  config.exchange = async (url, { signal }) => {
    entered.resolve(signal);
    return new Promise((resolve, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason)),
    );
  };
  const app = await createProviders(config);
  const state = new URL(
    (await route(app, "/auth/chatgpt")).headers.Location,
  ).searchParams.get("state");
  const res = new EventEmitter();
  const done = app.authorize(
    {
      method: "GET",
      url: "/auth/callback?code=x&client_id=issued&state=" + state,
    },
    res,
  );
  const signal = await entered.promise;
  res.emit("close");
  assert.equal(signal?.aborted, true);
  assert.equal(await done, true);
  await assert.rejects(app.connect("chatgpt"));
});

test("missing image receipts flag uncertain spend and hide upstream errors", async (t) => {
  const session = await (
    await createProviders(await scratch(t, { OPENROUTER_API_KEY: "fixture" }))
  ).connect("openrouter");
  let status;
  t.mock.method(globalThis, "fetch", async () => {
    if (!status) throw Error("sensitive");
    return new Response("sensitive", { status });
  });
  for (const [code, pattern] of [
    [undefined, /connection/i],
    [401, /key/i],
    [402, /credit/i],
    [403, /access/i],
    [503, /later/i],
  ]) {
    status = code;
    await assert.rejects(
      session.interpret({ type: "image/jpeg", data: "eA==" }),
      (error) => {
        assert.equal(error.uncertain, true);
        assert.equal(error.cost, undefined);
        assert.match(error.message, pattern);
        assert.doesNotMatch(error.message, /sensitive/);
        return true;
      },
    );
  }
});
test("approved router models resolve exact image-capable IDs and rate estimates", async (t) => {
  const p = await createProviders(
    await scratch(t, { OPENROUTER_API_KEY: "fictional" }),
  );
  for (const [id, example] of [
    ["deepseek/deepseek-v4.1-flash-1214", 0.021],
    ["meta/muse-ember-1.1", 0.0105],
    ["openai/gpt-6-luna", 0.015],
    ["anthropic/claude-opus-5.5", 0.6],
  ]) {
    const { models, model } = await p.connect("openrouter", id);
    assert.equal(model.modelId, id);
    const entry = models.getModel("openrouter", id);
    assert.ok(entry.input.includes("image"));
    assert.equal(
      Number((entry.cost.input * 0.1 + entry.cost.output * 0.01).toFixed(5)),
      example,
    );
  }
  await assert.rejects(p.connect("openrouter", "unknown"));
  await assert.rejects(p.connect("chatgpt", "meta/muse-ember-1.1"));
});
