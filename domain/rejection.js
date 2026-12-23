// Only messages deliberately authored for the caller may cross a tool or HTTP interface.
export class PublicError extends Error {
  constructor(message, code = "invalid_request") {
    super(message);
    this.code = code;
  }
}
