import {
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { z } from "zod";
import { PublicError } from "../domain/rejection.ts";

const names = {
  openrouter: "ARMILLARY_OPENROUTER_API_KEY",
  exa: "ARMILLARY_EXA_API_KEY",
};
const change = z.strictObject({
  provider: z.enum(["openrouter", "exa"]),
  key: z
    .string()
    .trim()
    .regex(/^[!-~]+$/)
    .nullable(),
});

const verificationFailure =
  "Couldn’t verify this key. Check that it’s valid and you’re online.";

async function verify(
  request: typeof fetch,
  provider: keyof typeof names,
  key: string,
  signal: AbortSignal,
) {
  try {
    if (provider === "openrouter") {
      const response = await request("https://openrouter.ai/api/v1/key", {
        headers: { authorization: "Bearer " + key },
        redirect: "error",
        signal,
      });
      if (response.ok && (await response.json()).data) return;
    } else {
      const response = await request("https://api.exa.ai/search", {
        method: "POST",
        headers: { "x-api-key": key, "content-type": "application/json" },
        body: JSON.stringify({ query: "armillary sphere" }),
        redirect: "error",
        signal,
      });
      if (response.ok && Array.isArray((await response.json()).results)) return;
    }
  } catch {
    // Neither transport errors nor provider responses are safe to display.
  }
  throw new PublicError(verificationFailure);
}

export function localKeys(
  dir: string,
  env: NodeJS.ProcessEnv,
  request = fetch,
) {
  const folder = join(dir, "keys");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const runtime = { ...env };
  const status: Record<string, "external" | "saved" | "missing"> = {};
  const pending = new Map<string, symbol>();
  for (const [provider, name] of Object.entries(names)) {
    if (env[name]?.trim()) {
      status[provider] = "external";
      continue;
    }
    try {
      runtime[name] = readFileSync(join(folder, provider), "utf8");
      status[provider] = "saved";
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      status[provider] = "missing";
    }
  }
  async function save(body: unknown, signal: AbortSignal) {
    const { provider, key } = change.parse(body);
    if (status[provider] === "external")
      throw new PublicError("Set outside Armillary");
    const file = join(folder, provider);
    const operation = Symbol();
    pending.set(provider, operation);
    if (key === null) rmSync(file, { force: true });
    else {
      const verification = AbortSignal.any([
        signal,
        AbortSignal.timeout(30_000),
      ]);
      await verify(request, provider, key, verification);
      if (verification.aborted) throw new PublicError(verificationFailure);
      if (pending.get(provider) !== operation)
        throw new PublicError("Check what you entered and try again.");
      const temporary = join(folder, randomUUID());
      try {
        writeFileSync(temporary, key, { flag: "wx", mode: 0o600 });
        renameSync(temporary, file);
      } finally {
        rmSync(temporary, { force: true });
      }
    }
    runtime[names[provider]] = key ?? undefined;
    status[provider] = key ? "saved" : "missing";
  }
  return { runtime, status, save };
}
