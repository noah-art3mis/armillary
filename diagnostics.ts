import { PublicError } from "./domain/rejection.ts";
import { constants } from "node:os";
import { randomUUID } from "node:crypto";

export function incident(
  stage: string,
  error: unknown,
  code = "internal",
  recovery = "retry",
) {
  const incidentId = randomUUID();
  const value = (error as { code?: unknown } | null)?.code;
  const cause =
    typeof value === "string" &&
    (Object.hasOwn(constants.errno, value) || value === "ERR_SQLITE_ERROR")
      ? value
      : "unknown";
  const failure = {
    incidentId,
    stage,
    code,
    recovery,
    at: new Date().toISOString(),
  };
  console.error(JSON.stringify({ ...failure, cause }));
  return failure;
}
export function safeMessage(stage: string, error: unknown) {
  if (error instanceof PublicError) return error.message;
  const { incidentId } = incident(stage, error);
  return "Operation failed (" + incidentId + ").";
}
