import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { spawnSync } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listen } from "./http.js";

const accounts = { alice: randomUUID(), bob: randomUUID() };

async function start(t, createArmillary) {
  const dir = mkdtempSync(join(tmpdir(), "armillary-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const server = listen({ accounts, dir, createArmillary });
  t.after(() => server[Symbol.asyncDispose]());
  await once(server, "listening");
  assert.equal(server.address().address, "127.0.0.1");
  return new URL(`http://127.0.0.1:${server.address().port}/mcp`);
}

function status(url, headers, method = "POST") {
  return new Promise((resolve, reject) => {
    request(url, { method, headers }, (res) => {
      res.resume();
      resolve(res.statusCode);
    })
      .on("error", reject)
      .end();
  });
}

test("rejects unauthorised requests before opening a database", async (t) => {
  const create = t.mock.fn();
  const url = await start(t, create);
  const authorization = "Bearer " + accounts.alice;
  assert.equal(await status(url, {}), 401);
  assert.equal(await status(url, { authorization: "Bearer invalid" }), 401);
  assert.equal(await status(url, { authorization, host: "bad.example" }), 403);
  assert.equal(
    await status(url, { authorization, origin: "https://bad.example" }),
    403,
  );
  assert.equal(await status(url, { authorization }, "GET"), 405);
  assert.equal(await status(new URL("/other", url), { authorization }), 404);
  assert.equal(create.mock.callCount(), 0);
});

test("fails closed on invalid or ambiguous account settings", () => {
  for (const invalid of [
    {},
    { alice: "" },
    { alice: null },
    { alice: "a b" },
    { "../alice": accounts.alice },
    { ...accounts, bob: accounts.alice },
  ]) {
    assert.throws(
      () => listen({ accounts: invalid, dir: tmpdir() }),
      /accounts/,
    );
  }
  assert.throws(() => listen({ accounts, dir: "." }), /directory/);
});

test("each account can resume only its own copy of the same investigation ID", async (t) => {
  const url = await start(t);
  async function connect(token) {
    const client = new Client({ name: "fixture", version: "1" });
    await client.connect(
      new StreamableHTTPClientTransport(url, {
        requestInit: { headers: { Authorization: "Bearer " + token } },
      }),
    );
    t.after(() => client.close());
    return client;
  }
  const session = randomUUID();
  const create = (client, source) =>
    client.callTool({
      name: "start_investigation",
      arguments: { session, source, view: "link" },
    });
  const read = (client) =>
    client.callTool({ name: "read_session", arguments: { session } });
  const first = await connect(accounts.alice);
  assert.equal(
    JSON.parse((await create(first, "North airport closed")).content[0].text)
      .session,
    session,
  );
  await first.close();
  const second = await connect(accounts.bob);
  assert.equal((await read(second)).isError, true);
  await create(second, "South airport closed");
  const resumed = await connect(accounts.alice);
  assert.equal(
    JSON.parse((await read(resumed)).content[0].text).source,
    "North airport closed",
  );
  assert.equal(
    JSON.parse((await read(second)).content[0].text).source,
    "South airport closed",
  );
});

test("startup errors never echo a malformed credential", () => {
  const result = spawnSync(process.execPath, ["mcp/http.js"], {
    env: { ARMILLARY_ACCOUNTS: accounts.alice, ARMILLARY_HTTP_DIR: tmpdir() },
    encoding: "utf8",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /accounts/);
  assert.ok(!result.stderr.includes(accounts.alice));
});

test("operator sees the failing stage without private error details", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const url = await start(t, () => {
    throw Object.assign(new Error(accounts.bob), { code: "EACCES" });
  });
  assert.equal(
    await status(url, { authorization: "Bearer " + accounts.alice }),
    500,
  );
  assert.deepEqual(
    log.mock.calls.map((call) => call.arguments),
    [["Armillary HTTP failed during application setup (EACCES)"]],
  );
});
