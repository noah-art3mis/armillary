import { test, vi } from "vitest";
import assert from "node:assert/strict";
import { ServerResponse } from "node:http";
import type { Watcher } from "../../application/session.ts";
import type { Investigation } from "../../domain/events.ts";
import { createCases } from "../../application/cases.ts";
import { snapshot } from "../../projections/snapshot.ts";
import { decode, encode } from "../../projections/stream.ts";
import {
  caseState,
  fixtureDiagnostics,
  fixtureResearch,
  memoryStore,
} from "../../checks/fixtures/cases.ts";
import { requestMessage } from "../../checks/fixtures/http.ts";
import { present } from "../../checks/fixtures/present.ts";
import * as publicationPolicy from "../research/publication.ts";
import { caseRequest } from "./routes.ts";

function streamRequest(watch: ReturnType<typeof createCases>["watch"]) {
  const req = requestMessage("GET");
  const res = new ServerResponse(req);
  const app = createCases({
    publicationPolicy,
    store: memoryStore(),
    settings: () => ({}),
    assets: {
      sources: () => fixtureResearch(),
      async allocate() {},
      async remove() {},
    },
    diagnostics: fixtureDiagnostics,
    admit: () => assert.fail("Unexpected admission"),
    openInvestigator: () => assert.fail("Unexpected investigator"),
  });
  app.get = () => snapshot(caseState());
  app.watch = watch;
  return {
    req,
    res,
    app,
    url: new URL("http://localhost/api/cases/a/events"),
    read: () => assert.fail("Unexpected read"),
    reply: () => assert.fail("Unexpected response"),
  };
}

function stateWithStatus(status: Investigation["status"]) {
  return snapshot(caseState({ status }));
}

test("slow viewers receive only the latest pending snapshot and finish", async () => {
  const chunks: Investigation["status"][] = [];
  let send: Watcher | undefined;
  const params = streamRequest((_id, callback) => {
    send = callback;
    return () => {};
  });
  const read = decode();
  vi.spyOn(params.res, "write").mockImplementation((data: unknown) => {
    assert.ok(typeof data === "string");
    chunks.push(read(data.slice(6)).status);
    return false;
  });
  await caseRequest(params);
  for (const status of ["running", "running", "done"] as const)
    present(send)(stateWithStatus(status));
  assert.equal(chunks.length, 1);
  params.res.emit("drain");
  assert.deepEqual(chunks, ["running", "done"]);
  assert.ok(params.res.writableEnded);
  await params.app.close();
});

test("unchanged sources cross the wire once per connection and edits arrive intact", () => {
  const out = encode(),
    read = decode();
  for (const [i, detail] of ["original", "original", "changed"].entries()) {
    const at = "2026-01-01T00:00:00.000Z";
    const state = snapshot(
      caseState({
        events: [
          {
            id: "a",
            parent: "claim",
            type: "source",
            title: "Source",
            at,
            capturedAt: at,
            origin: "upload",
            detail,
          },
        ],
      }),
    );
    const frame = out(state);
    assert.deepEqual(read(frame), state);
    if (i === 1) assert.ok(!frame.includes("original"));
  }
});

test("a stream unsubscribes when authority is revoked or expires", async () => {
  for (const reason of ["revoked", "expired"]) {
    let send: Watcher | undefined;
    let revoke: (() => void) | undefined;
    let active = true,
      connected = false;
    const params = streamRequest((_id, callback) => {
      send = callback;
      connected = true;
      return () => {
        connected = false;
      };
    });
    vi.spyOn(params.res, "end").mockImplementation(() => {
      params.res.emit("close");
      return params.res;
    });
    vi.spyOn(params.res, "write").mockImplementation(() =>
      assert.fail("unauthorized snapshot"),
    );
    await caseRequest({
      ...params,
      streamAccess: {
        active: () => active,
        onRevoke(callback) {
          revoke = callback;
          return () => {};
        },
      },
    });
    active = false;
    if (reason === "revoked") present(revoke)();
    present(send)(stateWithStatus("running"));
    assert.equal(connected, false);
    await params.app.close();
  }
});
