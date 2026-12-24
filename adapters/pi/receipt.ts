import type { AssistantMessage } from "@earendil-works/pi-ai";
export function usageReceipt(message: AssistantMessage) {
  return {
    cost: message.usage.cost.total,
    tokens: message.usage.totalTokens,
    receipted: message.usage.cost.totalFromProvider,
    aborted: message.stopReason === "aborted",
  };
}
