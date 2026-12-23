import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { caseRequest } from "./routes.js";
test("slow viewers receive only the latest pending snapshot and finish", async () => {
  const chunks = [];
  let send,
    closed = false;
  const res = Object.assign(new EventEmitter(), {
    writeHead() {},
    write(data) {
      chunks.push(JSON.parse(data.slice(6)));
      return false;
    },
    end() {
      closed = true;
    },
  });
  const app = {
    get() {},
    watch(id, cb) {
      send = cb;
      return () => {};
    },
  };
  await caseRequest({
    req: { method: "GET" },
    res,
    app,
    url: new URL("http://localhost/api/cases/a/events"),
  });
  for (const status of ["running", "running", "done"])
    send({ status, events: [] });
  assert.equal(chunks.length, 1);
  res.emit("drain");
  assert.deepEqual(
    chunks.map((x) => x.status),
    ["running", "done"],
  );
  assert.ok(closed);
});
test("unchanged sources cross the wire once per connection and edits arrive intact", async () => {
  const { encode, decode } = await import("../../projections/stream.js");
  const out = encode(),
    read = decode();
  for (const [i, detail] of ["original", "original", "changed"].entries()) {
    const state = { events: [{ id: "a", type: "source", detail }] };
    const frame = out(state);
    assert.deepEqual(read(frame), state);
    if (i === 1) assert.ok(!frame.includes("original"));
  }
});
test("a stream unsubscribes when authority is revoked or expires", async () => {
  for (const reason of ["revoked", "expired"]) {
    let send,
      revoke,
      active = true,
      connected = false;
    const res = Object.assign(new EventEmitter(), {
      writeHead() {},
      write() {
        assert.fail("unauthorized snapshot");
      },
      end() {
        this.writableEnded = true;
        this.emit("close");
      },
    });
    const app = {
      get() {},
      watch(id, cb) {
        connected = true;
        send = cb;
        return () => {
          connected = false;
        };
      },
    };
    await caseRequest({
      req: { method: "GET" },
      res,
      app,
      url: new URL("http://localhost/api/cases/abc/events"),
      streamAccess: {
        active: () => active,
        onRevoke: (cb) => {
          revoke = cb;
        },
      },
    });
    active = false;
    if (reason === "revoked") revoke();
    send({ status: "running", events: [] });
    assert.equal(connected, false);
  }
});
