import type { DatabaseSync } from "node:sqlite";
import type { Settings } from "./server.ts";
import type { Investigation } from "../domain/events.ts";
export type Funded = Investigation &
  Required<Pick<Investigation, "funding" | "modelId">>;
type Payload = {
  model: string;
  provider?: object;
  max_completion_tokens?: number;
  max_tokens?: number;
};
import { dailyNetwork } from "./network.ts";
import { routerModel } from "../adapters/openrouter/catalog.ts";
import { notice } from "./notice.ts";

// One Render process owns the disk. No awaits between checking and reserving.
const units = 1e9;
const debit = (value: number) => Math.ceil(value * units);
const denied = () => notice("Guest limit reached.", "guest_limit");
type Admission = { identity: string; existing: number; n: number };
function newAdmissions(rows: Admission[], dailyCases: number) {
  const fresh = rows.filter((row) => !row.existing);
  if (fresh.some((row) => row.n >= dailyCases)) throw denied();
  return fresh.map((row) => row.identity);
}

function pricedRequest(payload: Payload, modelId: string, amount: number) {
  const { input, output } = routerModel(modelId)!;

  const provider = {
    ...payload.provider,
    max_price: { prompt: input, completion: output, request: 0, image: 0 },
  };
  // Account conservatively for the uncompressed input including tools and media.
  const inputUnits = Math.ceil(
    Buffer.byteLength(JSON.stringify({ ...payload, provider })) * input * 1000,
  );
  const field =
    payload.max_completion_tokens != null
      ? "max_completion_tokens"
      : "max_tokens";
  const tokens = Math.floor((amount - inputUnits) / (output * 1000));
  if (tokens <= 0) throw denied();
  return {
    ...payload,
    provider,
    [field]: Math.min(payload[field] ?? tokens, tokens),
  };
}

export function allowance(
  db: DatabaseSync,
  settings: Settings,
  now = () => new Date(),
) {
  const active = new Set();
  const day = () => now().toISOString().split("T")[0];
  db.exec(`
 CREATE TABLE IF NOT EXISTS admissions(owner TEXT,day TEXT,investigation TEXT,PRIMARY KEY(owner,day,investigation));
 CREATE TABLE IF NOT EXISTS charges(day TEXT,investigation TEXT,amount INTEGER);
 CREATE INDEX IF NOT EXISTS charges_day ON charges(day);
 CREATE INDEX IF NOT EXISTS charges_case ON charges(investigation);`);
  const spent = db.prepare(
    "SELECT coalesce(sum(amount),0) total FROM charges WHERE investigation=?",
  );
  const daily = db.prepare(
    "SELECT coalesce(sum(amount),0) total FROM charges WHERE day=?",
  );
  const entry = db.prepare("INSERT INTO charges VALUES(?,?,?)");
  const update = db.prepare("UPDATE charges SET amount=? WHERE rowid=?");
  function remaining(id: string) {
    return Math.min(
      Math.floor(settings.caseUsd * units) - (spent.get(id)!.total as number),
      Math.floor(settings.dailyUsd * units) -
        (daily.get(day())!.total as number),
    );
  }
  function hold(id: string, amount: number) {
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > remaining(id))
      throw denied();
    const { lastInsertRowid } = entry.run(day(), id, amount);
    let closed = false;
    return {
      settle(actual?: number) {
        if (
          closed ||
          actual === undefined ||
          !Number.isFinite(actual) ||
          actual < 0
        )
          return;
        update.run(debit(actual), lastInsertRowid);
        closed = true;
      },
    };
  }
  function validate({ funding, modelId }: Funded) {
    if (funding.openrouter === "guest" && !settings.models.includes(modelId))
      throw notice("Choose a guest model or connect OpenRouter.");
  }
  const admissions = db.prepare(`
    SELECT ids.value AS identity, count(a.owner) AS n,
           count(*) FILTER (WHERE a.investigation=?) AS existing
    FROM json_each(?) ids LEFT JOIN admissions a ON a.owner=ids.value AND a.day=?
    GROUP BY ids.value`);
  const admit = db.prepare(
    "INSERT INTO admissions SELECT value,?,? FROM json_each(?)",
  );
  const cancel = db.prepare(
    "DELETE FROM admissions WHERE day=? AND investigation=? AND owner IN (SELECT value FROM json_each(?))",
  );
  function ledgerIds(
    owner: string,
    browser: string,
    network: string | undefined,
    date: string,
  ) {
    const ids = new Set([owner, browser]);
    if (network) ids.add(dailyNetwork(network, date));
    return [...ids];
  }
  function usage(owner: string, browser = owner, network?: string) {
    const date = day(),
      reset = new Date(date);
    reset.setUTCDate(reset.getUTCDate() + 1);
    const ids = ledgerIds(owner, browser, network, date);
    const counts = admissions
      .all(null, JSON.stringify(ids), date)
      .map((row) => row.n as number);
    const remaining = Math.max(0, settings.dailyCases - Math.max(...counts));
    return {
      remaining,
      resetAt: reset.toISOString(),
      sponsored:
        remaining > 0 &&
        (daily.get(date)!.total as number) <
          Math.floor(settings.dailyUsd * units),
    };
  }
  function start(
    owner: string,
    state: Funded,
    browser = owner,
    network?: string,
  ) {
    validate(state);
    if (!Object.values(state.funding).includes("guest")) return () => {};
    const identities = [
      ...new Set([owner, browser, network].filter((id): id is string => !!id)),
    ];
    if (identities.some((id) => active.has(id)))
      throw notice("Another guest investigation is running.");
    if (remaining(state.id) <= 0) throw denied();
    const date = day();
    const ids = ledgerIds(owner, browser, network, date);
    const rows = admissions.all(state.id, JSON.stringify(ids), date);
    const pending = JSON.stringify(
      newAdmissions(rows as Admission[], settings.dailyCases),
    );
    admit.run(date, state.id, pending);
    for (const id of identities) active.add(id);
    return ({ cancelIntake = false } = {}) => {
      for (const id of identities) active.delete(id);
      if (cancelIntake) cancel.run(date, state.id, pending);
    };
  }
  function model(id: string, modelId: string, payload: Payload) {
    if (payload.model !== modelId || !settings.models.includes(modelId))
      throw denied();
    const amount = remaining(id);
    const request = pricedRequest(payload, modelId, amount);
    return { payload: request, hold: hold(id, amount) };
  }
  return {
    usage,
    validate,
    start,
    model,
    reserve: (id: string, usd: number) => hold(id, debit(usd)),
  };
}
