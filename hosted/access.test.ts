import type { TestContext } from "vitest";
import type { Browser } from "./access.ts";
import { z } from "zod";
import { hostedSettings } from "../checks/fixtures/hosted.ts";
import { requestJSON } from "../checks/fixtures/http.ts";
import { present } from "../checks/fixtures/present.ts";
import { test, vi } from "vitest";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { access } from "./access.ts";
const config = hostedSettings();
const message = z.object({ text: z.string() });
function setup(t: TestContext) {
  const db = new DatabaseSync(":memory:");
  t.onTestFinished(() => db.close());
  let now = Date.now();
  const sent: z.infer<typeof message>[] = [];
  const a = access(
    db,
    config,
    async (_url, init) => {
      sent.push(message.parse(requestJSON(init)));
      return Response.json({ id: "fake" });
    },
    () => now,
  );
  const visit = (cookie = "") => {
    let header = "";
    const session = present(
      a.visit(cookie, (value) => {
        header = value;
      }),
    );
    assert.ok(header);
    return { ...session, cookie: header.split(";")[0], header };
  };
  return { a, visit, sent, advance: (n: number) => (now += n) };
}
test("guest, optional sign-in, cross-device account, and sign-out isolate credentials", async (t) => {
  const { a, visit, sent } = setup(t);
  const alice = visit(),
    other = visit();
  assert.match(alice.header, /HttpOnly/);
  assert.match(alice.header, /Secure/);
  a.setKey(alice, "exa", "guest-example");
  assert.equal(a.key(visit(alice.cookie), "exa"), "guest-example");
  assert.equal(a.key(other, "exa"), undefined);
  const sign = async (v: Browser) => {
    await a.send(v, "Alice@example.test", new AbortController().signal);
    const token = present(sent.at(-1)).text.split("#sign-in=")[1];
    assert.ok(token);
    const cookie = a.signIn(v, token);
    assert.throws(() => a.signIn(other, token));
    return visit(cookie);
  };
  const user = await sign(alice);
  assert.notEqual(user.owner, alice.owner);
  assert.equal(user.email, "alice@example.test");
  assert.equal(a.key(user, "exa"), undefined);
  a.setKey(user, "exa", "account-example");
  const next = await sign(other);
  assert.equal(a.key(next, "exa"), "account-example");
  const guest = visit(a.signOut(user));
  assert.equal(a.key(guest, "exa"), "guest-example");
  assert.notEqual(visit(user.cookie).owner, user.owner);
  assert.equal(a.key(next, "exa"), "account-example");
  a.setKey(next, "exa", null);
  assert.equal(a.key(next, "exa"), undefined);
});
test("links expire, sends are throttled across browsers and addresses", async (t) => {
  const { a, visit, sent, advance } = setup(t);
  const v = visit();
  for (let i = 0; i < 3; i++)
    await a.send(v, "alice@example.test", new AbortController().signal);
  await assert.rejects(
    a.send(visit(), "ALICE@example.test", new AbortController().signal),
  );
  for (let i = 0; i < 7; i++)
    await a.send(v, i + "@example.test", new AbortController().signal);
  await assert.rejects(
    a.send(v, "bob@example.test", new AbortController().signal),
  );
  assert.equal(sent.length, 10);
  advance(15 * 60000);
  assert.throws(() => a.signIn(v, sent[0].text.split("#sign-in=")[1]));
  advance(3600000);
  await a.send(v, "alice@example.test", new AbortController().signal);
  advance(30 * 86400000);
  assert.notEqual(visit(v.cookie).owner, v.owner);
});
test("inactive sessions cannot call the API or regain guest secrets", (t) => {
  const { a, visit, advance } = setup(t);
  const v = visit();
  a.setKey(v, "exa", "fixture");
  advance(30 * 86400000);
  assert.equal(
    a.visit(v.cookie, () => {}, false),
    null,
  );
  assert.notEqual(visit(v.cookie).owner, v.owner);
});
test("rotating a session invalidates all other pending links", async (t) => {
  const { a, visit, sent } = setup(t);
  const session = visit();
  for (const address of ["one@example.test", "two@example.test"])
    await a.send(session, address, new AbortController().signal);
  const [first, second] = sent.map((s) => s.text.split("#sign-in=")[1]);
  a.signIn(session, first);
  assert.throws(() => a.signIn(session, second));
});
test("email requests respect cancellation and flag unknown email delivery", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.onTestFinished(() => db.close());
  const signals: (AbortSignal | null | undefined)[] = [];
  const a = access(db, config, async (url, init) => {
    signals.push(init?.signal);
    throw Error("lost response");
  });
  const session = present(a.visit("", () => {}));
  const cancel = new AbortController();
  await assert.rejects(
    a.send(session, "a@example.test", cancel.signal),
    /confirm/i,
  );
  assert.deepEqual(signals, [cancel.signal]);
});

test("rotating a browser session closes its live streams only", (t) => {
  const { a, visit } = setup(t);
  const guest = visit(),
    other = visit();
  let closed = 0;
  a.onRevoke(other, () => assert.fail("other session revoked"));
  const off = a.onRevoke(guest, () =>
    assert.fail("disconnected stream retained"),
  );
  off();
  a.onRevoke(guest, () => closed++);
  a.signOut(guest);
  assert.equal(closed, 1);
});
test("expiring a signed-in session only retires its guest library", async (t) => {
  const { a, visit, sent, advance } = setup(t);
  const guest = visit();
  a.setKey(guest, "exa", "guest");
  await a.send(guest, "user@example.test", new AbortController().signal);
  const signed = visit(a.signIn(guest, sent[0].text.split("#sign-in=")[1]));
  a.setKey(signed, "exa", "account");
  advance(30 * 86400000);
  const removed: string[] = [];
  await a.expire(async (owner) => {
    removed.push(owner);
    return true;
  });
  assert.deepEqual(removed, [guest.owner]);
  assert.equal(a.key(signed, "exa"), "account");
  assert.equal(a.key(guest, "exa"), undefined);
});

test("cleanup continues after a failed guest deletion and retries it later", async (t) => {
  const { a, visit, advance } = setup(t);
  const first = visit(),
    second = visit();
  a.setKey(first, "exa", "first");
  a.setKey(second, "exa", "second");
  advance(30 * 86400000);
  const logs = vi.spyOn(console, "warn").mockImplementation(() => {});
  await a.expire(async (owner) => {
    if (owner === first.owner)
      throw Object.assign(Error("private path"), { code: "EBUSY" });
    return true;
  });
  assert.equal(a.key(second, "exa"), undefined);
  assert.equal(a.key(first, "exa"), "first");
  assert.deepEqual(logs.mock.calls[0], ["Guest cleanup deferred", "EBUSY"]);
  const retried: string[] = [];
  await a.expire(async (owner) => {
    retried.push(owner);
    return true;
  });
  assert.deepEqual(retried, [first.owner]);
  assert.equal(a.key(first, "exa"), undefined);
});
