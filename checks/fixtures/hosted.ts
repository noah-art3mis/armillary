import type { Settings } from "../../hosted/server.ts";
import { defaultModel } from "../../adapters/openrouter/catalog.ts";

export function hostedSettings(fields: Partial<Settings> = {}): Settings {
  return {
    origin: "https://test.example",
    secret: "fictional",
    accounts: true,
    from: "sender@example.test",
    resend: "fixture",
    sessionDays: 30,
    models: [defaultModel],
    caseUsd: 0.2,
    dailyUsd: 10,
    dailyCases: 3,
    openrouter: "fake",
    exa: "fake",
    ...fields,
  };
}
