import type { Api, AssistantMessage, Model } from "@earendil-works/pi-ai";

export function assistantMessage(
  model: Model<Api>,
  fields: Partial<AssistantMessage> = {},
): AssistantMessage {
  const zeros = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  return {
    role: "assistant",
    api: model.api,
    provider: model.provider,
    model: model.id,
    timestamp: Date.now(),
    stopReason: "stop",
    usage: { ...zeros, totalTokens: 0, cost: { ...zeros, total: 0 } },
    content: [],
    ...fields,
  };
}

export function billedAnswer(
  model: Model<Api>,
  value: unknown,
  total: number,
  totalTokens: number,
): AssistantMessage {
  const answer = assistantMessage(model, {
    content: [{ type: "text", text: JSON.stringify(value) }],
  });
  answer.usage.totalTokens = totalTokens;
  answer.usage.cost.total = total;
  answer.usage.cost.totalFromProvider = true;
  return answer;
}
