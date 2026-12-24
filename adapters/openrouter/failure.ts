export function providerFailure(status?: number) {
  if (status === 401) return ["provider_auth", "reconnect"];
  if (status === 402) return ["provider_credit", "check_balance"];
  if (status === 403) return ["provider_access", "check_access"];
  if (status === 429) return ["rate_limited", "wait"];
  if (status! >= 500) return ["provider_unavailable", "wait"];
  return ["internal", "retry"];
}
