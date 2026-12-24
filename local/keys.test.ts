import type { TestContext } from "vitest";
import { z } from "zod";
import { caseBody, configBody } from "../checks/fixtures/http.ts";
import { test, vi } from "vitest";
import assert from "node:assert/strict";
import { mkdtemp, rm, stat, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "./http.ts";

async function library(t: TestContext, env: NodeJS.ProcessEnv = {}) {
  const dir = await mkdtemp(join(tmpdir(), "local-keys-"));
  const calls: [string, RequestInit | undefined][] = [];
  const pending = Promise.withResolvers<void>(),
    started = Promise.withResolvers<void>();
  const verifyFetch: typeof fetch = async (url, options) => {
    assert.ok(typeof url === "string");
    calls.push([url, options]);
    if (JSON.stringify(options).includes("delayed")) {
      started.resolve();
      await pending.promise;
    }
    if (JSON.stringify(options).includes("bad-secret"))
      throw Error("bad-secret");
    return Response.json(url.endsWith("/key") ? { data: {} } : { results: [] });
  };
  const start = () => serve({ dir, env, verifyFetch });
  let server = await start();
  t.onTestFinished(async () => {
    await server.close();
    await rm(dir, { recursive: true });
  });
  async function request(path: string, options?: RequestInit) {
    const response = await fetch(server.origin + path, options);
    const body = await response.text();
    assert.doesNotMatch(body, /secret/);
    const data: unknown = body && JSON.parse(body);
    return { status: response.status, data };
  }
  return {
    calls,
    submit: (provider = "openrouter", id?: string) =>
      request("/api/cases" + (id ? "/" + id : ""), {
        method: "POST",
        headers: { origin: server.origin, "content-type": "application/json" },
        body: JSON.stringify(
          id
            ? { action: "resume" }
            : provider === "airport"
              ? { provider }
              : { provider, text: "Airport fixture" },
        ),
      }),
    dir,
    pending,
    started,
    config: async () =>
      configBody
        .extend({
          localKeys: z.object({ openrouter: z.string(), exa: z.string() }),
        })
        .parse((await request("/api/config")).data),
    save: async (
      provider: string,
      key: string | null,
      origin = server.origin,
    ) =>
      (
        await request("/api/keys", {
          method: "POST",
          headers: { origin, "content-type": "application/json" },
          body: JSON.stringify({ provider, key }),
        })
      ).status,
    async restart() {
      await server.close();
      server = await start();
    },
  };
}
test("Settings verifies a private OpenRouter key, activates it immediately and keeps it across restarts", async (t) => {
  const app = await library(t);
  const available = async () =>
    (await app.config()).providers.find((p) => p.id === "openrouter")
      ?.available;
  assert.equal(await available(), false);
  assert.equal(await app.save("openrouter", " secret-one "), 204);
  assert.equal(await available(), true);
  const [[url, options]] = app.calls;
  assert.equal(url, "https://openrouter.ai/api/v1/key");
  assert.equal(
    new Headers(options?.headers).get("authorization"),
    "Bearer secret-one",
  );
  assert.equal(options?.redirect, "error");
  assert.equal(
    (await stat(join(app.dir, "keys", "openrouter"))).mode & 0o777,
    0o600,
  );
  await app.restart();
  assert.equal(await available(), true);
});
test("rejected replacements preserve both keys, removal survives restart, and status never includes secrets", async (t) => {
  const app = await library(t);
  const status = async () => (await app.config()).localKeys;
  assert.deepEqual(await status(), { openrouter: "missing", exa: "missing" });
  assert.equal(await app.save("exa", "secret-search"), 204);
  const [[url, options]] = app.calls;
  assert.equal(url, "https://api.exa.ai/search");
  assert.equal(new Headers(options?.headers).get("x-api-key"), "secret-search");
  assert.equal(options?.redirect, "error");
  assert.equal((await app.config()).searchProviders[0].available, true);
  assert.equal(await app.save("openrouter", "secret-first"), 204);
  assert.equal(await app.save("openrouter", "secret-next"), 204);
  for (const id of ["openrouter", "exa"])
    assert.equal(await app.save(id, "bad-secret"), 400);
  await app.restart();
  assert.deepEqual(await status(), { openrouter: "saved", exa: "saved" });
  assert.equal(
    await readFile(join(app.dir, "keys", "openrouter"), "utf8"),
    "secret-next",
  );
  assert.equal(
    await readFile(join(app.dir, "keys", "exa"), "utf8"),
    "secret-search",
  );
  for (const id of ["openrouter", "exa"])
    assert.equal(await app.save(id, null), 204);
  assert.equal(
    (await app.config()).providers.find((p) => p.id === "openrouter")
      ?.available,
    false,
  );
  await app.restart();
  assert.deepEqual(await status(), { openrouter: "missing", exa: "missing" });
});
test("external settings stay read-only and unsafe requests never reach providers", async (t) => {
  const app = await library(t, { ARMILLARY_EXA_API_KEY: "secret-external" });
  assert.equal((await app.config()).localKeys.exa, "external");
  assert.equal(await app.save("exa", null), 400);
  assert.equal(await app.save("exa", "secret"), 400);
  assert.equal(
    await app.save("openrouter", "secret", "https://unrelated.test"),
    403,
  );
  assert.equal(await app.save("../other", "secret"), 400);
  assert.equal(await app.save("openrouter", "secret\ninjected"), 400);
  assert.deepEqual(app.calls, []);
});
test("removing a key from another tab cancels an outstanding replacement", async (t) => {
  const app = await library(t);
  await app.save("openrouter", "secret");
  const attempt = app.save("openrouter", "delayed");
  await app.started.promise;
  assert.equal(await app.save("openrouter", null), 204);
  app.pending.resolve();
  assert.equal(await attempt, 400);
  await app.restart();
  assert.equal((await app.config()).localKeys.openrouter, "missing");
});
test("disconnecting during verification aborts the provider request", async (t) => {
  const app = await library(t);
  const result = app.save("exa", "delayed").catch(() => null);
  await app.started.promise;
  await app.restart();
  const signal = app.calls[0][1]?.signal;
  app.pending.resolve();
  await result;
  assert.equal(signal?.aborted, true);
});
test("starting and resuming live cases requires both services, examples and saved cases remain accessible", async (t) => {
  const app = await library(t);
  assert.equal((await app.submit("airport")).status, 201);
  await app.save("openrouter", "secret-router");
  assert.equal((await app.submit()).status, 400);
  await app.save("exa", "secret-search");
  const created = await app.submit();
  assert.equal(created.status, 201);
  const createdCase = caseBody.parse(created.data);
  await app.restart();
  await app.save("exa", null);
  assert.ok((await app.config()).cases.some((c) => c.id === createdCase.id));
  assert.equal((await app.submit("openrouter", createdCase.id)).status, 400);
  await app.save("exa", "secret-search");
  await app.save("openrouter", null);
  assert.equal((await app.submit()).status, 400);
  assert.equal((await app.submit("openrouter", createdCase.id)).status, 400);
});
test("a 30 second verification deadline cancels a pending replacement without retry or loss", async (t) => {
  const app = await library(t);
  await app.save("exa", "secret-original");
  const timer = new AbortController();
  const deadline = vi
    .spyOn(AbortSignal, "timeout")
    .mockReturnValue(timer.signal);
  t.onTestFinished(() => deadline.mockRestore());
  const result = app.save("exa", "delayed");
  await app.started.promise;
  timer.abort();
  const cancelled = app.calls[1][1]?.signal?.aborted;
  app.pending.resolve();
  const status = await result;
  assert.equal(cancelled, true);
  assert.equal(deadline.mock.calls[0][0], 30_000);
  assert.equal(status, 400);
  assert.equal(app.calls.length, 2);
  assert.equal(
    await readFile(join(app.dir, "keys", "exa"), "utf8"),
    "secret-original",
  );
});
