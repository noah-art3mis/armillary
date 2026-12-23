import { routerModel } from "../catalog.js";
import { imageReader } from "./image.js";
import { plan } from "./plan.js";
import { createModels } from "@earendil-works/pi-ai";
import { openrouterProvider } from "@earendil-works/pi-ai/providers/openrouter";
import { openaiProvider } from "@earendil-works/pi-ai/providers/openai";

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
    reason: "Set OPENROUTER_API_KEY on the local server.",
  },
  {
    id: "chatgpt",
    label: "ChatGPT",
    provider: "openai",
    modelId: "gpt-6-luna",
    reason: "Continue with ChatGPT to connect your plan.",
  },
];

export async function createProviders({ env = process.env, ...settings }) {
  const { credentials, authorize } = await plan(settings);
  const models = createModels({
    credentials,
    identity,
    authContext: {
      env: async (name) =>
        name === "OPENROUTER_API_KEY" ? env[name]?.trim() : undefined,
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
    getModels: () => chat,
    getAllModels: () => all,
  });
  const openai = openaiProvider();
  models.setProvider({ ...openai, auth: { oauth: openai.auth.oauth } });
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
    if (!choice) throw Error("Unknown provider");
    const { provider, reason } = choice;
    if (
      selection !== undefined &&
      (id !== "openrouter" || !routerModel(selection))
    )
      throw Error("Unknown model");
    // Earlier investigations only saved the provider. Resume with their original model.
    const modelId = selection ?? choice.modelId;
    if (!(await models.checkAuth(provider))) throw Error(reason);
    return {
      models,
      model: { provider, modelId },
      decide(stage, data, systemPrompt, signal) {
        return models.completeSimple(
          models.getModel(provider, modelId),
          {
            systemPrompt,
            messages: [
              {
                role: "user",
                timestamp: Date.now(),
                content: JSON.stringify(data),
              },
            ],
          },
          { signal },
        );
      },
      interpret: imageReader(models, models.getModel(provider, modelId)),
    };
  }
  return { options, connect, authorize };
}
