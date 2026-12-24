import { reviewer } from "./review.js";
import { PublicError } from "../../domain/rejection.js";
import { routerModel } from "./catalog.js";
import { imageReader } from "./image.js";
import { createModels } from "@earendil-works/pi-ai";
import { openrouterProvider } from "@earendil-works/pi-ai/providers/openrouter";

export const identity = {
  client: "armillary",
  attribution: {
    name: "Armillary",
    url: "https://github.com/noah-art3mis/armillary",
  },
};
const choices = [
  {
    id: "openrouter",
    label: "OpenRouter",
    provider: "openrouter",
    modelId: "deepseek/deepseek-v4.1-flash",
    reason: "Set ARMILLARY_OPENROUTER_API_KEY on the local server.",
  },
];

export async function createProviders({ env = process.env, hostedStream }) {
  const models = createModels({
    identity,
    authContext: {
      env: async (name) =>
        name === "OPENROUTER_API_KEY"
          ? env.ARMILLARY_OPENROUTER_API_KEY?.trim()
          : undefined,
      fileExists: async () => false,
    },
  });
  const router = openrouterProvider();
  function priced(model) {
    const rates = routerModel(model.id);
    if (!rates) return model;
    const { input, output, cacheRead } = rates;
    return { ...model, cost: { ...model.cost, input, output, cacheRead } };
  }
  const chat = router.getModels().map(priced);
  const all = router.getAllModels().map(priced);
  models.setProvider({
    ...router,
    ...(hostedStream
      ? { streamSimple: (...args) => hostedStream(router, ...args) }
      : {}),
    getModels: () => chat,
    getAllModels: () => all,
  });
  async function options() {
    return Promise.all(
      choices.map(async ({ id, label, provider, reason }) => {
        const available = Boolean(await models.checkAuth(provider));
        return { id, label, available, ...(!available && { reason }) };
      }),
    );
  }
  async function connect(id, selection) {
    const choice = choices.find((c) => c.id === id);
    if (!choice) throw new PublicError("Unknown provider");
    const { provider, reason } = choice;
    if (
      selection !== undefined &&
      (id !== "openrouter" || !routerModel(selection))
    )
      throw new PublicError("Unknown model");
    // Earlier investigations only saved the provider. Resume with their original model.
    const modelId = selection ?? choice.modelId;
    if (!(await models.checkAuth(provider)))
      throw new PublicError(reason, "provider_auth");
    return {
      models,
      model: { provider, modelId },
      review:
        !hostedStream && env.ARMILLARY_REVIEW === "1"
          ? reviewer(models, models.getModel(provider, modelId))
          : undefined,
      interpret: imageReader(models, models.getModel(provider, modelId)),
    };
  }
  return { options, connect };
}
