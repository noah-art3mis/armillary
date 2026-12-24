export function usageReceipt(message) {
  return {
    cost: message.usage.cost.total,
    tokens: message.usage.totalTokens,
    receipted: message.usage.cost.totalFromProvider,
    aborted: message.stopReason === "aborted",
  };
}
