import { PublicError } from "./domain/rejection.ts";
import { constants } from "node:os";
import { randomUUID } from "node:crypto";

export function incident(stage, error, code = "internal", recovery = "retry") {
  const incidentId = randomUUID();
  const value = error?.code;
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
export function safeMessage(stage, error) {
  if (error instanceof PublicError) return error.message;
  const { incidentId } = incident(stage, error);
  return "Operation failed (" + incidentId + ").";
}
