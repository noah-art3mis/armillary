// Only messages deliberately authored for the caller may cross a tool or HTTP interface.
export class PublicError extends Error {
  declare code: string;
  declare invalid?: { id: string; type: string; action: string }[];
  declare searchUnavailable?: string;
  constructor(message?: string, code = "invalid_request") {
    super(message);
    this.code = code;
  }
}
