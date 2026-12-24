import type { DatabaseSync } from "node:sqlite";
import type { Settings } from "./server.ts";
export type Browser = {
  id: string;
  owner: string;
  guest: string;
  email?: string | null;
  network?: string;
};
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHash,
} from "node:crypto";
import { z } from "zod";
import { notice } from "./notice.ts";
const token = () => randomBytes(32).toString("base64url");
const hash = (s: string) => createHash("sha256").update(s).digest("base64url");
const hour = 3600000;
export function access(
  db: DatabaseSync,
  config: Settings,
  request = fetch,
  clock = Date.now,
  beforeKeySave = () => {},
) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS accounts(email TEXT PRIMARY KEY, owner TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,owner TEXT,guest TEXT,expires INTEGER);
 CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
 CREATE TABLE IF NOT EXISTS links(id TEXT PRIMARY KEY, browser TEXT,session TEXT,email TEXT,created INTEGER);
 CREATE TABLE IF NOT EXISTS connections(owner TEXT,provider TEXT,secret BLOB,PRIMARY KEY(owner,provider));
 `);
  const master = createHash("sha256").update(config.secret).digest();
  const q = (s: string) => db.prepare(s);
  function cookie(value: string) {
    return (
      "__Host-armillary=" +
      value +
      "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" +
      config.sessionDays * 86400
    );
  }
  function open(owner = token(), guest = owner) {
    const secret = token();
    q("INSERT INTO sessions(id,owner,guest,expires) VALUES (?,?,?,?)").run(
      hash(secret),
      owner,
      guest,
      clock() + config.sessionDays * 24 * hour,
    );
    return secret;
  }
  function visit(
    raw: string | undefined,
    set: (cookie: string) => void,
    create = true,
  ) {
    const now = clock();
    let secret = raw?.match(/(?:^|;\s*)__Host-armillary=([\w-]+)/)?.[1];
    const lookup = () =>
      q(
        "SELECT sessions.id,sessions.owner,sessions.guest,email FROM sessions LEFT JOIN accounts USING(owner) WHERE id=? AND expires>?",
      ).get(hash(secret!), now) as Browser | undefined;
    if (!secret || !lookup()) {
      if (!create) return null;
      secret = open();
    }
    const session = lookup()!;
    q("UPDATE sessions SET expires=? WHERE id=?").run(
      now + config.sessionDays * 24 * hour,
      session.id,
    );
    set(cookie(secret));
    return session;
  }
  function setKey(
    { owner }: { owner: string },
    provider: string,
    value: string | null,
  ) {
    if (value === null) {
      q("DELETE FROM connections WHERE owner=? AND provider=?").run(
        owner,
        provider,
      );
      return;
    }
    beforeKeySave();
    if (!/^[!-~]+$/.test(value)) throw notice("Check your API key.");
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", master, iv);
    cipher.setAAD(Buffer.from(owner + ":" + provider));
    const data = Buffer.concat([cipher.update(value), cipher.final()]);
    q("INSERT OR REPLACE INTO connections VALUES(?,?,?)").run(
      owner,
      provider,
      Buffer.concat([iv, cipher.getAuthTag(), data]),
    );
  }
  function key({ owner }: { owner: string }, provider: string) {
    const row = q(
      "SELECT secret FROM connections WHERE owner=? AND provider=?",
    ).get(owner, provider);
    if (!row) return;
    const bytes = Buffer.from(row.secret as Uint8Array),
      cipher = createDecipheriv("aes-256-gcm", master, bytes.subarray(0, 12));
    cipher.setAAD(Buffer.from(owner + ":" + provider));
    cipher.setAuthTag(bytes.subarray(12, 28));
    return Buffer.concat([
      cipher.update(bytes.subarray(28)),
      cipher.final(),
    ]).toString();
  }
  function active(session: Browser) {
    return !!q("SELECT 1 FROM sessions WHERE id=? AND expires>?").get(
      session.id,
      clock(),
    );
  }
  function requireSession(session: Browser) {
    if (!active(session)) throw notice("Access denied.");
  }
  const streams = new Map<string, Set<() => void>>();
  function onRevoke({ id }: Browser, close: () => void) {
    if (!streams.has(id)) streams.set(id, new Set());
    const listeners = streams.get(id)!;
    listeners.add(close);
    return () => {
      listeners.delete(close);
      if (!listeners.size) streams.delete(id);
    };
  }
  function revoke(id: string) {
    q("DELETE FROM sessions WHERE id=?").run(id);
    for (const close of streams.get(id) ?? []) close();
    streams.delete(id);
  }
  function signOut(session: Browser) {
    requireSession(session);
    revoke(session.id);
    return cookie(open(session.guest));
  }
  return {
    // TODO: Offer verified, opt-in email reminders before guest deletion.
    // A guest does not have an email address. Never infer one from account use.
    async expire(removeGuest: (guest: string) => Promise<boolean>) {
      const now = clock();
      const expired = q("SELECT id, guest FROM sessions WHERE expires<=?").all(
        now,
      ) as Pick<Browser, "id" | "guest">[];
      if (!expired.length) return;
      for (const { id } of expired)
        for (const close of streams.get(id) ?? []) close();
      const activeGuests = new Set(
        q(
          "SELECT guest FROM sessions WHERE expires>? UNION SELECT owner AS guest FROM accounts",
        )
          .all(now)
          .map((r) => r.guest),
      );
      const removed = [],
        retired = [];
      for (const [guest, sessions] of Map.groupBy(
        expired,
        (row) => row.guest,
      )) {
        if (!activeGuests.has(guest)) {
          try {
            if (!(await removeGuest(guest))) continue;
          } catch (error) {
            console.warn(
              "Guest cleanup deferred",
              (error as NodeJS.ErrnoException).code ?? "unknown",
            );
            continue;
          }
          removed.push(guest);
        }
        for (const { id } of sessions) retired.push(id);
      }
      q(
        "DELETE FROM connections WHERE owner IN (SELECT value FROM json_each(?))",
      ).run(JSON.stringify(removed));
      q(
        "DELETE FROM sessions WHERE id IN (SELECT value FROM json_each(?))",
      ).run(JSON.stringify(retired));
      q("DELETE FROM links WHERE created<=?").run(now - hour);
    },
    visit,
    active,
    requireSession,
    onRevoke,
    key,
    setKey,
    signOut,
    async send(session: Browser, address: string, signal: AbortSignal) {
      requireSession(session);
      if (session.email) throw notice("Sign out first.");
      const email = z.email().parse(address.trim().toLowerCase());
      const now = clock();
      q("DELETE FROM links WHERE created<=?").run(now - hour);
      const row = q(
        "SELECT count(*) FILTER(WHERE email=?) AS recipient,count(*) FILTER(WHERE browser=?) AS browser FROM links",
      ).get(email, session.guest) as { recipient: number; browser: number };
      if (row.recipient >= 3 || row.browser >= 10)
        throw notice("Too many sign-in requests. Try again later.");
      const code = token();
      q("INSERT INTO links VALUES(?,?,?,?,?)").run(
        hash(code),
        session.guest,
        session.id,
        email,
        now,
      );
      const response = await request("https://api.resend.com/emails", {
        signal,
        method: "POST",
        redirect: "error",
        headers: {
          authorization: "Bearer " + config.resend,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: config.from,
          to: [email],
          subject: "Sign in to Armillary",
          text:
            "Open this link in the browser where you requested it. It expires in 15 minutes. If you did not request it, ignore this email.\n\n" +
            config.origin +
            "/#sign-in=" +
            code,
        }),
      }).catch(() => {
        throw notice(
          "We could not confirm delivery. Check your inbox before requesting another link.",
        );
      });
      if (!response.ok) throw notice("Could not send the sign-in email.");
    },
    signIn(session: Browser, code: string) {
      requireSession(session);
      const link = q(
        "SELECT email FROM links WHERE id=? AND session=? AND created>?",
      ).get(hash(code), session.id, clock() - 15 * 60000) as
        { email: string } | undefined;
      if (!link) throw notice("Request a new link in this browser.");
      q("INSERT OR IGNORE INTO accounts VALUES(?,?)").run(link.email, token());
      const { owner } = q("SELECT owner FROM accounts WHERE email=?").get(
        link.email,
      ) as { owner: string };
      q("UPDATE links SET id=? WHERE id=?").run(token(), hash(code));
      revoke(session.id);
      return cookie(open(owner, session.guest));
    },
  };
}
