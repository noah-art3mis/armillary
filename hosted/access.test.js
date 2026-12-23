import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { access } from "./access.js";
const config = {
  secret: "fictional",
  sessionDays: 30,
  origin: "https://test.example",
  from: "sender@example.test",
  resend: "fixture",
};
function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  let now = Date.now();
  const sent = [];
  const a = access(
    db,
    config,
    async (url, { body }) => {
      sent.push(JSON.parse(body));
      return Response.json(
        url.includes("openrouter") ? { key: "test-router" } : { id: "fake" },
      );
    },
    () => now,
  );
  const visit = (cookie = "") => {
    let header;
    const session = a.visit(cookie, (v) => (header = v));
    return { ...session, cookie: header.split(";")[0], header };
  };
  return { a, visit, sent, advance: (n) => (now += n) };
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
  const sign = async (v) => {
    await a.send(v, "Alice@example.test");
    const token = sent.at(-1).text.split("#sign-in=")[1];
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
  for (let i = 0; i < 3; i++) await a.send(v, "alice@example.test");
  await assert.rejects(a.send(visit(), "ALICE@example.test"));
  for (let i = 0; i < 7; i++) await a.send(v, i + "@example.test");
  await assert.rejects(a.send(v, "bob@example.test"));
  assert.equal(sent.length, 10);
  advance(15 * 60000);
  assert.throws(() => a.signIn(v, sent[0].text.split("#sign-in=")[1]));
  advance(3600000);
  await a.send(v, "alice@example.test");
  advance(30 * 86400000);
  assert.notEqual(visit(v.cookie).owner, v.owner);
});
test("OAuth verifier is bound to the browser and consumed once", async (t) => {
  const { a, visit } = setup(t);
  const user = visit();
  const url = new URL(a.begin(user));
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  await assert.rejects(a.exchange(visit(), "code"));
  await a.exchange(user, "code");
  assert.equal(a.key(user, "openrouter"), "test-router");
  await assert.rejects(a.exchange(user, "code"));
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
    await a.send(session, address);
  const [first, second] = sent.map((s) => s.text.split("#sign-in=")[1]);
  a.signIn(session, first);
  assert.throws(() => a.signIn(session, second));
});
test("auth provider calls respect cancellation and flag unknown email delivery", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const signals = [];
  const a = access(db, config, async (url, init) => {
    signals.push(init.signal);
    throw Error("lost response");
  });
  const session = a.visit("", () => {});
  const cancel = new AbortController();
  await assert.rejects(
    a.send(session, "a@example.test", cancel.signal),
    /confirm/i,
  );
  a.begin(session);
  await assert.rejects(a.exchange(session, "code", cancel.signal));
  assert.deepEqual(signals, [cancel.signal, cancel.signal]);
});
