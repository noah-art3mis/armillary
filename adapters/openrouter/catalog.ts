// OpenRouter base USD per million tokens, 22 Dec 2026. Receipts take priority.
// Artificial Analysis Intelligence Index v5.1, max reasoning, same snapshot.
// https://artificialanalysis.ai/models/comparisons/deepseek-v4-1-flash-vs-gpt-6-luna
// https://artificialanalysis.ai/models/comparisons/muse-ember-1-1-vs-claude-opus-5-5
export const routerModels = [
  {
    id: "deepseek/deepseek-v4.1-flash-1214",
    label: "DeepSeek V4.1 Flash 1214",
    intelligence: 38,
    input: 0.15,
    output: 0.6,
    cacheRead: 0.003,
  },
  {
    id: "openai/gpt-6-luna",
    label: "GPT-6 Luna",
    intelligence: 24,
    input: 0.1,
    output: 0.5,
    cacheRead: 0.01,
  },
  {
    id: "meta/muse-ember-1.1",
    label: "Muse Ember 1.1",
    intelligence: 37,
    input: 0.07,
    output: 0.35,
    cacheRead: 0.002,
  },
  {
    id: "anthropic/claude-opus-5.5",
    label: "Claude Opus 5.5",
    intelligence: 55,
    input: 4,
    output: 20,
    cacheRead: 0.2,
  },
];
export const defaultModel = routerModels[0].id;
export function routerModel(id?: string) {
  return routerModels.find((m) => m.id === id);
}
