import { randomUUID, randomBytes, createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { jwtVerify, createRemoteJWKSet } from "jose";
import { InMemoryCredentialStore } from "@earendil-works/pi-ai";

const issuer = "https://auth.openai.com";
const resource = "https://api.openai.com/v1";
const scope = "chatgpt.tokens.use.direct";
const random = () => randomBytes(32).toString("base64url");
async function optional(path) {
  try {
    return await readFile(path, "utf8");
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
}

// One local server owns this directory. Pi serializes logins and refreshes
// on its per-provider queue. Commit a rotation before exposing the token.
class Account extends InMemoryCredentialStore {
  constructor(path) {
    super();
    this.path = path;
  }
  async modify(provider, update, options) {
    return super.modify(
      provider,
      async (current) => {
        const credential = await update(current);
        if (!credential) return;
        const next = { ...current, ...credential };
        const temp = this.path + "." + randomUUID();
        try {
          await writeFile(temp, JSON.stringify(next), {
            mode: 0o600,
            flag: "wx",
          });
          await rename(temp, this.path);
        } finally {
          await rm(temp, { force: true });
        }
        return next;
      },
      options,
    );
  }
  async load() {
    const saved = await optional(this.path);
    if (saved) await super.modify("openai", async () => JSON.parse(saved));
  }
}

export async function plan({
  dir,
  origin,
  exchange = fetch,
  keys = createRemoteJWKSet(new URL("/.well-known/jwks.json", issuer)),
}) {
  if (
    new URL(origin).hostname !== "127.0.0.1" ||
    new URL(origin).protocol !== "http:"
  )
    throw Error("ChatGPT requires a loopback address.");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const credentials = new Account(join(dir, "chatgpt.json"));
  await credentials.load();
  const hostFile = join(dir, "chatgpt-host");
  const registration = join(dir, "chatgpt-client");
  let pending;
  const redirect_uri = origin + "/auth/callback";
  async function start() {
    let host = await optional(hostFile);
    if (!host) {
      host = randomUUID();
      await writeFile(hostFile, host, { mode: 0o600, flag: "wx" });
    }
    const account = await credentials.read("openai");
    const state = random(),
      nonce = random(),
      verifier = random();
    const issued = account?.clientId ?? (await optional(registration));
    pending = { state, nonce, verifier, account, issued };
    const url = new URL("/api/accounts/authorize", issuer);
    url.search = new URLSearchParams({
      client_id: issued ?? "dynamic_agent_client",
      ...(account
        ? { id_token_hint: account.idToken }
        : issued
          ? {}
          : { agent_name_hint: "Armillary" }),
      ext_agent_host_id: "urn:uuid:" + host,
      redirect_uri,
      resource,
      response_type: "code",
      scope: "openid profile email offline_access resource.invoke " + scope,
      state,
      nonce,
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    });
    return url.href;
  }
  async function finish(params, signal) {
    if (!pending || params.get("state") !== pending.state) throw Error();
    const { account, nonce, verifier, issued } = pending;
    pending = undefined;
    const clientId = params.get("client_id") ?? issued;
    const code = params.get("code");
    if (
      !code ||
      params.has("error") ||
      !clientId ||
      clientId === "dynamic_agent_client" ||
      (issued && issued !== clientId)
    )
      throw Error();
    if (!issued)
      await writeFile(registration, clientId, { mode: 0o600, flag: "wx" });
    const response = await exchange(issuer + "/api/accounts/oauth/token", {
      method: "POST",
      redirect: "error",
      signal,
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        code_verifier: verifier,
        redirect_uri,
        resource,
        client_id: clientId,
      }),
    });
    if (!response.ok) throw Error();
    const token = await response.json();
    const { payload } = await jwtVerify(token.id_token, keys, {
      issuer,
      audience: clientId,
      requiredClaims: ["exp", "sub", "nonce"],
    });
    if (
      !payload.sub ||
      payload.nonce !== nonce ||
      (account && payload.sub !== account.subject)
    )
      throw Error();
    const scopes = token.scope.split(/\s+/);
    if (
      !scopes.includes(scope) ||
      !Number.isFinite(token.expires_in) ||
      token.expires_in <= 0 ||
      ![token.access_token, token.refresh_token].every(
        (x) => typeof x === "string" && x,
      )
    )
      throw Error();
    signal.throwIfAborted();
    await credentials.modify("openai", async () => ({
      type: "oauth",
      clientId,
      subject: payload.sub,
      access: token.access_token,
      refresh: token.refresh_token,
      expires: Date.now() + token.expires_in * 1000,
      scopes,
      idToken: token.id_token,
    }));
  }
  async function authorize(req, res) {
    const { pathname, searchParams } = new URL(req.url, origin);
    if (!["/auth/chatgpt", "/auth/callback"].includes(pathname)) return false;
    const headers = {
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "Content-Type": "text/plain; charset=utf-8",
    };
    const login = pathname === "/auth/chatgpt";
    if (
      req.method !== "GET" ||
      (login && req.headers["sec-fetch-site"] !== "same-origin")
    ) {
      res.writeHead(403, headers);
      res.end("Start sign-in from Armillary.");
      return true;
    }
    const controller = new AbortController();
    const disconnect = () => controller.abort();
    try {
      if (!login) {
        res.once("close", disconnect);
        if (res.destroyed) return true;
        await finish(searchParams, controller.signal);
        controller.signal.throwIfAborted();
      }
      res.writeHead(303, {
        ...headers,
        Location: login ? await start() : origin + "/",
      });
      res.end();
    } catch {
      if (controller.signal.aborted) return true;
      res.writeHead(400, headers);
      res.end("ChatGPT connection failed. Return to Armillary and try again.");
    } finally {
      if (!login) res.off("close", disconnect);
    }
    return true;
  }
  return { authorize, credentials };
}
