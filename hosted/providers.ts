import type { AsyncLocalStorage } from "node:async_hooks";
import type { Browser, access as createAccess } from "./access.ts";
import type { allowance, Funded } from "./allowance.ts";
import type { Investigation } from "../domain/events.ts";
import type { Settings } from "./server.ts";
type Billing = ReturnType<typeof allowance>;
import { incident } from "../diagnostics.ts";
import { createProviders } from "../adapters/openrouter/index.ts";
import { createResearch } from "../adapters/research/index.ts";
import { routerModel } from "../adapters/openrouter/catalog.ts";
import { notice, Notice } from "./notice.ts";

export function fundingPolicy(
  owner: string,
  settings: Settings,
  access: ReturnType<typeof createAccess>,
  billing: Billing,
  request: typeof fetch,
  onIdle: () => void,
  browser: AsyncLocalStorage<Browser>,
) {
  const resolve = (state: Funded, provider: "openrouter" | "exa") => {
    const personal = state.funding[provider] === "personal";
    const key = personal ? access.key({ owner }, provider) : settings[provider];
    if (!key) throw notice("Connect the selected provider before continuing.");
    return key;
  };
  function validate(state: Investigation): Funded {
    access.requireSession(browser.getStore()!);
    if (
      state.provider !== "openrouter" ||
      !routerModel(state.modelId) ||
      !state.funding
    )
      throw notice("Select a model and funding source.");
    const funded = state as Funded;
    billing.validate(funded);
    resolve(funded, "openrouter");
    resolve(funded, "exa");
    return funded;
  }
  function begin(input: Investigation) {
    const state = validate(input);
    const release = billing.start(
      owner,
      state,
      browser.getStore()!.guest,
      browser.getStore()!.network,
    );
    let blocked = false;
    function reserve<T>(fn: () => T) {
      try {
        return fn();
      } catch (error) {
        if (error instanceof Notice) blocked = true;
        throw error;
      }
    }
    const check = (provider: "openrouter" | "exa", key: string) => {
      if (blocked || resolve(state, provider) !== key)
        throw notice("Check your provider settings.");
    };
    function research(dir: string) {
      const apiKey = resolve(state, "exa");
      return createResearch({
        dir,
        apiKey,
        fetch: request,
        authorizeSearch(amount) {
          check("exa", apiKey);
          if (state.funding.exa === "guest")
            return reserve(() => billing.reserve(state.id, amount));
        },
      });
    }
    async function connect() {
      const key = resolve(state, "openrouter");
      const providers = await createProviders({
        env: { ARMILLARY_OPENROUTER_API_KEY: key },
        hostedStream(router, model, context, options) {
          let hold: ReturnType<Billing["model"]>["hold"] | undefined;
          const stream = router.streamSimple(model, context, {
            ...options,
            fetch: async (url, init) => {
              check("openrouter", key);
              if (state.funding.openrouter === "guest") {
                const payload = JSON.parse(init!.body as string);
                const approved = reserve(() =>
                  billing.model(state.id, state.modelId, payload),
                );
                hold = approved.hold;
                init = { ...init, body: JSON.stringify(approved.payload) };
              }
              return request(url, { ...init, redirect: "error" });
            },
          });
          // Failed and interrupted attempts retain the hold unless the provider
          // supplied a receipt. The same hook covers image intake.
          stream
            .result()
            .then((message) => {
              const cost = message.usage?.cost;
              if (cost?.totalFromProvider) hold?.settle(cost.total);
            })
            .catch((error) => incident("model_settlement", error));
          return stream;
        },
      });
      return providers.connect(state.provider, state.modelId);
    }
    return {
      release,
      blocked: () => blocked,
      research,
      connect,
    };
  }
  return {
    checkSession: () => access.requireSession(browser.getStore()!),
    begin,
    onIdle,
  };
}
