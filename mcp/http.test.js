import airport from "../checks/fixtures/airport.json" with { type: "json" };
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { spawnSync } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listen } from "./http.js";

const accounts = { alice: randomUUID(), bob: randomUUID() };

async function start(t, createArmillary, collection) {
  const dir = mkdtempSync(join(tmpdir(), "armillary-"));
  t.after(() => rmSync(dir, { recursive: true }));
  if (collection) {
    mkdirSync(join(dir, "alice"));
    writeFileSync(join(dir, "alice", "averitec-dev.json"), collection);
  }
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

async function connect(t, url, token) {
  const client = new Client({ name: "fixture", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(url, {
      requestInit: { headers: { Authorization: "Bearer " + token } },
    }),
  );
  t.after(() => client.close());
  return client;
}

test("each account can resume only its own copy of the same investigation ID", async (t) => {
  const url = await start(t);
  const session = randomUUID();
  const create = (client, source) =>
    client.callTool({
      name: "start_investigation",
      arguments: { session, source, view: "link" },
    });
  const read = (client) =>
    client.callTool({ name: "read_session", arguments: { session } });
  const first = await connect(t, url, accounts.alice);
  assert.equal(
    JSON.parse((await create(first, "North airport closed")).content[0].text)
      .session,
    session,
  );
  await first.close();
  const second = await connect(t, url, accounts.bob);
  assert.equal((await read(second)).isError, true);
  await create(second, "South airport closed");
  const resumed = await connect(t, url, accounts.alice);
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

test("an HTTP viewer follows a separate writer and reopens a completed report", async (t) => {
  const url = await start(t);
  const viewer = await connect(t, url, accounts.alice);
  const writer = await connect(t, url, accounts.alice);
  const other = await connect(t, url, accounts.bob);
  const session = randomUUID();
  const call = (client, name, args = {}) =>
    client.callTool({ name, arguments: { session, ...args } });
  const uri = (await viewer.listTools()).tools.find(
    (tool) => tool.name === "start_investigation",
  )._meta.ui.resourceUri;
  assert.ok(
    (await viewer.readResource({ uri })).contents[0].text.includes(
      "data-embedded",
    ),
  );
  const write = async ([name, args]) => {
    const result = await call(writer, name, args);
    assert.ok(!result.isError, result.content[0]?.text);
    return result.structuredContent;
  };
  assert.ok((await write(airport[0])).embedded);
  assert.ok((await call(other, "read_graph", { after: 0 })).isError);
  const read = async (after) =>
    (await call(viewer, "read_graph", { after })).structuredContent;
  const { cursor } = await read(0);
  const pending = read(cursor);
  for (const step of airport.slice(1, -1)) await write(step);
  assert.equal(
    (await call(viewer, "open_graph")).structuredContent.report,
    undefined,
  );
  await write(airport.at(-1));
  assert.ok((await pending).events.length);
  const snapshot = await read(0);
  assert.equal(snapshot.events.at(-1).type, "report");
  assert.ok(snapshot.events.at(-1).archive);
  const reopened = await call(viewer, "open_graph");
  assert.match(reopened.structuredContent.report, /cargo/);
  assert.equal(reopened.structuredContent.restored, true);
});

for (const collection of [undefined, "private malformed file"])
  test(
    "unavailable collection protects account storage: " +
      (collection ? "malformed" : "missing"),
    async (t) => {
      const client = await connect(
        t,
        await start(t, undefined, collection),
        accounts.alice,
      );
      const result = await client.callTool({
        name: "start_investigation",
        arguments: { session: randomUUID(), randomAVeriTeC: true },
      });
      assert.ok(result.isError);
      assert.equal(result.content[0].text, "AVeriTeC collection unavailable");
    },
  );
