import type { TestContext } from "vitest";
import { z } from "zod";
import { present } from "../../checks/fixtures/present.ts";
import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createProviders } from "./index.ts";
const origin = "http://127.0.0.1:10944";
async function scratch(t: TestContext, env: NodeJS.ProcessEnv = {}) {
  const dir = await mkdtemp(join(tmpdir(), "provider-test-"));
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return { dir, origin, env };
}
test("only OpenRouter is offered and an unconfigured router stays offline", async (t) => {
  const config = await scratch(t, { OPENAI_API_KEY: "private" });
  const p = await createProviders(config);
  assert.deepEqual(
    (await p.options()).map((o) => [o.id, o.available]),
    [["openrouter", false]],
  );
  await assert.rejects(p.connect("chatgpt"), /Unknown provider/);
  await assert.rejects(p.connect("openrouter"), /ARMILLARY_OPENROUTER_API_KEY/);
  const connected = await createProviders({
    ...config,
    env: { ARMILLARY_OPENROUTER_API_KEY: "private" },
  });
  const { models, model } = await connected.connect("openrouter");
  assert.deepEqual(model, {
    provider: "openrouter",
    modelId: "deepseek/deepseek-v4.1-flash",
  });
  assert.ok(models.getModel(model.provider, model.modelId));
  assert.equal((await models.getAuth("openrouter"))?.auth?.apiKey, "private");
  assert.equal((await connected.options())[0].available, true);
  assert.doesNotMatch(JSON.stringify(await connected.options()), /private/);
});

test("separate intake reads an image once and reports attributed observations and actual router spend", async (t) => {
  const config = await scratch(t, { ARMILLARY_OPENROUTER_API_KEY: "fixture" });
  const service = await createProviders(config);
  const session = await service.connect("openrouter");
  const requestSchema = z.looseObject({
    messages: z.array(z.looseObject({ content: z.unknown() })),
  });
  const requests: z.infer<typeof requestSchema>[] = [];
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
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
    assert.ok(typeof options?.body === "string");
    requests.push(requestSchema.parse(JSON.parse(options.body)));
    const usage = {
      prompt_tokens: 45,
      completion_tokens: 28,
      total_tokens: 73,
      is_byok: false,
    };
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
      ...(billing !== "missing" && {
        usage: { ...usage, ...(billing !== "estimate" && { cost: 0.003 }) },
      }),
    };
    return new Response(
      "data: " + JSON.stringify(item) + "\n\ndata: [DONE]\n\n",
      { headers: { "Content-Type": "text/event-stream" } },
    );
  });
  const image = { name: "do not trust.jpg", type: "image/jpeg", data: "eA==" };
  const result = await session.interpret(image, {});
  assert.equal(result.text, "Airport closed");
  assert.deepEqual(
    result.regions,
    z.object({ regions: z.unknown() }).parse(JSON.parse(answer)).regions,
  );
  assert.match(result.observations.join(" "), /top.*Empty hall/);
  assert.match(result.observations.join(" "), /Date cropped/);
  assert.equal(result.cost, 0.003);
  assert.equal(result.usage.input, 45);
  assert.equal(requests.length, 1);
  assert.match(JSON.stringify(requests[0]), /data:image\/jpeg;base64,eA==/);
  assert.doesNotMatch(JSON.stringify(requests[0]), /do not trust/);
  const instructions = requests[0].messages[0].content;
  assert.ok(typeof instructions === "string");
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
  assert.ok(present(estimated.cost) > 0);
  assert.ok(!estimated.uncertain);
  billing = "receipt";
  answer = "Not JSON";
  await assert.rejects(session.interpret(image, {}), { cost: 0.003 });
});

test("missing image receipts flag uncertain spend and hide upstream errors", async (t) => {
  const session = await (
    await createProviders(
      await scratch(t, { ARMILLARY_OPENROUTER_API_KEY: "fixture" }),
    )
  ).connect("openrouter");
  let status: number | undefined;
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
    if (!status) throw Error("sensitive");
    return new Response("sensitive", { status });
  });
  for (const [code, pattern] of [
    [undefined, /connection/i],
    [401, /key/i],
    [402, /credit/i],
    [403, /access/i],
    [503, /later/i],
  ] as const) {
    status = code;
    await assert.rejects(
      session.interpret({ type: "image/jpeg", data: "eA==" }),
      (error) => {
        assert.ok(error instanceof Error && "uncertain" in error);
        assert.equal(error.uncertain, true);
        assert.equal("cost" in error ? error.cost : undefined, undefined);
        assert.match(error.message, pattern);
        assert.doesNotMatch(error.message, /sensitive/);
        return true;
      },
    );
  }
});
test("approved router models resolve exact image-capable IDs and rate estimates", async (t) => {
  const p = await createProviders(
    await scratch(t, { ARMILLARY_OPENROUTER_API_KEY: "fictional" }),
  );
  for (const [id, example] of [
    ["deepseek/deepseek-v4.1-flash-1214", 0.021],
    ["meta/muse-ember-1.1", 0.0105],
    ["openai/gpt-6-luna", 0.015],
    ["anthropic/claude-opus-5.5", 0.6],
  ] as const) {
    const { models, model } = await p.connect("openrouter", id);
    assert.equal(model.modelId, id);
    const entry = present(models.getModel("openrouter", id));
    assert.ok(entry.input.includes("image"));
    assert.equal(
      Number((entry.cost.input * 0.1 + entry.cost.output * 0.01).toFixed(5)),
      example,
    );
  }
  await assert.rejects(p.connect("openrouter", "unknown"));
  await assert.rejects(p.connect("chatgpt", "meta/muse-ember-1.1"));
});
