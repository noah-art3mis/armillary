// Only messages deliberately authored for the caller may cross a tool or HTTP interface.
export class PublicError extends Error {
  constructor(message, code = "invalid_request", status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
export function providerFailure(status) {
  if (status === 401) return ["provider_auth", "reconnect"];
  if (status === 402) return ["provider_credit", "check_balance"];
  if (status === 403) return ["provider_access", "check_access"];
  if (status === 429) return ["rate_limited", "wait"];
  if (status >= 500) return ["provider_unavailable", "wait"];
  return ["internal", "retry"];
}
