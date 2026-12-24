import type { IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import type { Browser } from "./access.ts";
import { readJson, requestFailed } from "../adapters/http/errors.ts";
import { networkId } from "./network.ts";
import { existsSync, statfsSync } from "node:fs";
import { exportLibrary } from "./export.ts";
import { AsyncLocalStorage } from "node:async_hooks";
import { reference } from "./reference.ts";
import { blindItem } from "../bench/averitec.js";
import { createServer } from "node:http";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { openCases } from "../adapters/workspace.ts";
import { routerModel, routerModels } from "../adapters/openrouter/catalog.ts";
import { caseRequest, pages, servePage } from "../adapters/http/routes.ts";
import { access } from "./access.ts";
import { allowance } from "./allowance.ts";
import { notice } from "./notice.ts";
import { fundingPolicy } from "./providers.ts";

export type Settings = ReturnType<typeof settings>;
function settings(env: NodeJS.ProcessEnv) {
  const required = z.string().trim().min(1);
  const dollars = z.coerce.number().positive();
  const models = required
    .parse(env.GUEST_ALLOWED_MODELS)
    .split(",")
    .map((m) => m.trim());
  if (!models.every(routerModel)) throw Error("Unknown guest model");
  return {
    origin: "",
    secret: required.parse(env.ARMILLARY_SECRET),
    accounts: !!(env.RESEND_API_KEY?.trim() && env.RESEND_FROM?.trim()),
    from: env.RESEND_FROM?.trim(),
    resend: env.RESEND_API_KEY?.trim(),
    sessionDays: 30,
    models,
    caseUsd: dollars.parse(env.GUEST_CASE_BUDGET_USD),
    dailyUsd: dollars.parse(env.GLOBAL_DAILY_BUDGET_USD),
    dailyCases: z.coerce.number().int().positive().parse(env.GUEST_DAILY_CASES),
    openrouter: required.parse(env.ARMILLARY_OPENROUTER_API_KEY),
    exa: required.parse(env.ARMILLARY_EXA_API_KEY),
  };
}
type RequestBody = {
  email?: string;
  token?: string;
  key?: unknown;
  action?: unknown;
};
async function read(req: IncomingMessage): Promise<RequestBody> {
  const parts = [];
  let length = 0;
  for await (const part of req) {
    length += part.length;
    if (length > 16 * 1024 * 1024) throw notice("Request exceeds 16 MiB.");
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString());
}

export async function start({
  dir,
  env = process.env,
  request = fetch,
  preview = false,
  clock = Date.now,
  space = () => {
    const { bavail, bsize } = statfsSync(dir);
    return bavail * bsize;
  },
}: {
  dir: string;
  env?: NodeJS.ProcessEnv;
  request?: typeof fetch;
  preview?: boolean;
  clock?: () => number;
  space?: () => number;
}) {
  const config = settings(env);
  const storageLow = () => space() < 100 * 1024 * 1024;
  const rows = env.AVERITEC_DIR
    ? JSON.parse(
        await readFile(join(env.AVERITEC_DIR, "averitec-dev.json"), "utf8"),
      )
    : null;
  if (!preview) {
    const origin = new URL(env.ARMILLARY_ORIGIN || env.RENDER_EXTERNAL_URL!);
    if (origin.protocol !== "https:")
      throw Error("Hosted origin must use HTTPS");
    config.origin = origin.origin;
  }
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, "hosted.sqlite"));
  const storageMessage =
    "Storage is nearly full. New work is paused. You can still export or delete cases.";
  const auth = access(db, config, request, clock, () => {
      if (storageLow()) throw notice(storageMessage);
    }),
    billing = allowance(db, config);
  const browser = new AsyncLocalStorage<Browser>();
  const libraries = new Map<
    string,
    { pending: number; idle: () => void; app: ReturnType<typeof openCases> }
  >();
  let cleanup: Promise<void> | undefined;
  function expire() {
    return (cleanup ??= auth
      .expire(async (guest) => {
        if (libraries.has(guest)) return false;
        if (!/^[a-zA-Z0-9_-]+$/.test(guest))
          throw Error("Invalid guest identifier");
        await rm(join(dir, "libraries", guest), {
          recursive: true,
          force: true,
        });
        return true;
      })
      .finally(() => {
        cleanup = undefined;
      }));
  }
  await expire();
  function acquire(owner: string) {
    let entry = libraries.get(owner);
    if (!entry) {
      const idle = () => {
        if (!entry!.pending && !entry!.app.busy() && libraries.delete(owner))
          void entry!.app.close();
      };
      entry = {
        pending: 0,
        idle,
        app: openCases({
          dir: join(dir, "libraries", owner),
          hosted: fundingPolicy(
            owner,
            config,
            auth,
            billing,
            request,
            idle,
            browser,
          ),
        }),
      };
      libraries.set(owner, entry);
    }
    entry.pending++;
    return {
      app: entry.app,
      release() {
        entry.pending--;
        entry.idle();
      },
    };
  }
  const server = createServer(async (req, res) => {
    let renew: (() => void) | undefined;
    const reply = (code: number, data?: unknown) => {
      if (code !== 403 && !res.hasHeader("Set-Cookie")) renew?.();
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    const deny = () => reply(403, { error: "Access denied." });
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
    );
    try {
      const { method } = req;
      if (method === "GET" && req.url === "/healthz") {
        await expire();
        return reply(200, { ok: true, storageLow: storageLow() });
      }
      const url = new URL(req.url!, config.origin),
        path = url.pathname;
      if (req.headers.host !== url.host || url.origin !== config.origin)
        return deny();
      if (method === "GET" && pages.has(path)) {
        if (path === "/")
          auth.visit(req.headers.cookie, (v) => res.setHeader("Set-Cookie", v));
        return await servePage(req, res, path, config.origin);
      }
      if (
        (req.headers.origin && req.headers.origin !== config.origin) ||
        !["same-origin", "none", undefined].includes(
          req.headers["sec-fetch-site"] as string | undefined,
        )
      )
        return deny();
      if (method !== "GET" && req.headers.origin !== config.origin)
        return deny();
      if (
        method === "POST" &&
        req.headers["content-type"]?.split(";")[0] !== "application/json"
      )
        return deny();
      if (!req.headers.cookie?.includes("__Host-armillary=")) return deny();
      let cookie: string;
      const session = auth.visit(
        req.headers.cookie,
        (value) => (cookie = value),
        false,
      );
      if (!session) return deny();
      renew = () => {
        if (auth.active(session)) res.setHeader("Set-Cookie", cookie);
      };
      const cancellation = new AbortController();
      res.once("close", () => {
        if (!res.writableFinished) cancellation.abort();
      });
      session.network = networkId(
        req,
        !preview && env.RENDER === "true",
        config.secret,
      );
      const { owner } = session;
      const marker = req.headers["x-armillary-session"];
      if (marker !== undefined && marker !== session.id) return deny();
      if (path === "/api/config")
        res.setHeader("X-Armillary-Session", session.id);
      let body: RequestBody | undefined;
      if (method === "POST") {
        body = await readJson(() => read(req));
        if (!auth.active(session)) return deny();
        if (!config.accounts && ["/api/email", "/api/sign-in"].includes(path))
          return reply(404, { error: "Page unavailable." });
        if (path === "/api/email") {
          await auth.send(session, body.email!, cancellation.signal);
          return reply(204);
        }
        if (path === "/api/sign-in") {
          res.setHeader("Set-Cookie", auth.signIn(session, body.token!));
          return reply(204);
        }
        if (path === "/api/sign-out") {
          res.setHeader("Set-Cookie", auth.signOut(session));
          return reply(204);
        }
        if (path === "/api/keys" && body?.key !== null && storageLow())
          return reply(507, { error: storageMessage });
        if (path === "/api/keys") {
          const { provider, key } = z
            .strictObject({
              provider: z.enum(["openrouter", "exa"]),
              key: z.string().trim().min(1).nullable(),
            })
            .parse(body);
          auth.setKey(session, provider, key);
          return reply(204);
        }
      }
      if (method === "GET" && path === "/api/averitec" && rows)
        return reply(200, blindItem(rows));
      const low = storageLow();
      if (
        method === "POST" &&
        (path === "/api/cases" ||
          (path.startsWith("/api/cases/") && body?.action !== "pause")) &&
        low
      )
        return reply(507, {
          error: storageMessage,
        });
      if (path !== "/api/config" && !path.startsWith("/api/cases"))
        return reply(404, { error: "Page unavailable." });
      const lease =
        low && !existsSync(join(dir, "libraries", owner))
          ? null
          : acquire(owner);
      if (!lease && method === "GET" && path === "/api/cases")
        return reply(200, []);
      if (!lease && !(method === "GET" && path === "/api/config"))
        return reply(404, { error: "Investigation not found." });
      try {
        if (method === "GET" && path === "/api/cases/export") {
          renew();
          return await exportLibrary(lease!.app, res, () =>
            auth.requireSession(session),
          );
        }
        const benchmark = /^\/api\/cases\/([a-f0-9-]+)\/reference$/.exec(path);
        if (rows && method === "GET" && benchmark) {
          const answer = reference(rows, lease!.app.get(benchmark[1]));
          return answer
            ? reply(200, answer)
            : reply(404, { error: "Reference unavailable." });
        }
        if (method === "GET" && path === "/api/config") {
          const connected = {
            openrouter: !!auth.key(session, "openrouter"),
            exa: !!auth.key(session, "exa"),
          };
          return reply(200, {
            cases: lease?.app.titles() ?? [],
            hosted: {
              accounts: config.accounts,
              storageLow: low,
              usage: billing.usage(owner, session.guest, session.network),
              benchmark: !!rows,
              email: session.email,
              connected,
              guestModels: config.models,
              caseUsd: config.caseUsd,
              dailyCases: config.dailyCases,
            },
            searchProviders: [{ id: "exa", label: "Exa", available: true }],
            providers: [
              { id: "airport", label: "Airport example", available: true },
              {
                id: "openrouter",
                label: "OpenRouter",
                available: true,
                models: connected.openrouter
                  ? routerModels.map((m) => m.id)
                  : config.models,
              },
            ],
          });
        }
        await browser.run(session, () =>
          caseRequest({
            app: lease!.app,
            req,
            res,
            url,
            hosted: true,
            streamAccess: {
              active: () => auth.active(session),
              onRevoke: (close) => auth.onRevoke(session, close),
            },
            reply,
            read: () => body,
          }),
        );
      } finally {
        lease?.release();
      }
    } catch (error) {
      requestFailed(error, res, reply);
    }
  });
  server.listen(Number(env.PORT), preview ? "127.0.0.1" : "0.0.0.0");
  await once(server, "listening");
  if (preview)
    config.origin =
      "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  return {
    origin: config.origin,
    async close() {
      server.close();
      server.closeAllConnections();
      await Promise.all(
        [...libraries.values()].map((entry) => entry.app.close()),
      );
      await cleanup;
      db.close();
    },
  };
}
