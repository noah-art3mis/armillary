import { createProviders } from "../local/providers/index.js";
import {
  createResearch,
  searchCost,
  readCost,
} from "../local/research/index.js";
import { routerModel } from "../local/catalog.js";
import { notice, Notice } from "./notice.js";

export function fundingPolicy(
  owner,
  settings,
  access,
  billing,
  request,
  onIdle,
  browser,
) {
  const resolve = (state, provider) => {
    const personal = state.funding[provider] === "personal";
    const key = personal ? access.key({ owner }, provider) : settings[provider];
    if (!key) throw notice("Connect the selected provider before continuing.");
    return key;
  };
  function validate(state) {
    access.requireSession(browser.getStore());
    if (
      state.provider !== "openrouter" ||
      !routerModel(state.modelId) ||
      !state.funding
    )
      throw notice("Select a model and funding source.");
    billing.validate(state);
    resolve(state, "openrouter");
    resolve(state, "exa");
  }
  function begin(state) {
    validate(state);
    const release = billing.start(
      owner,
      state,
      browser.getStore().guest,
      browser.getStore().network,
    );
    let blocked = false;
    function reserve(fn) {
      try {
        return fn();
      } catch (error) {
        if (error instanceof Notice) blocked = true;
        throw error;
      }
    }
    const check = (provider, key) => {
      if (blocked || resolve(state, provider) !== key)
        throw notice("Check your provider settings.");
    };
    function research(dir) {
      const apiKey = resolve(state, "exa");
      return createResearch({
        dir,
        apiKey,
        fetch: async (url, options) => {
          check("exa", apiKey);
          const hold =
            state.funding.exa === "guest"
              ? reserve(() =>
                  billing.reserve(
                    state.id,
                    url.endsWith("/search") ? searchCost : readCost,
                  ),
                )
              : null;
          const response = await request(url, options);
          if (hold && response.ok) {
            const receipt = await response.clone().json();
            hold.settle(receipt.costDollars?.total);
          }
          return response;
        },
      });
    }
    async function connect() {
      const key = resolve(state, "openrouter");
      const providers = await createProviders({
        env: { ARMILLARY_OPENROUTER_API_KEY: key },
        hostedStream(router, model, context, options) {
          let hold;
          const stream = router.streamSimple(model, context, {
            ...options,
            fetch: async (url, init) => {
              check("openrouter", key);
              if (state.funding.openrouter === "guest") {
                const payload = JSON.parse(init.body);
                hold = reserve(() =>
                  billing.model(state.id, state.modelId, payload),
                );
                init = { ...init, body: JSON.stringify(payload) };
              }
              return request(url, { ...init, redirect: "error" });
            },
          });
          // Failed and interrupted attempts retain the hold unless the provider
          // supplied a receipt. The same hook covers image intake.
          stream.result().then((message) => {
            const cost = message.usage?.cost;
            if (cost?.totalFromProvider) hold?.settle(cost.total);
          });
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
    checkSession: () => access.requireSession(browser.getStore()),
    begin,
    onIdle,
  };
}
