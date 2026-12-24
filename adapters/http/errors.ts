import type { ServerResponse } from "node:http";
import { PublicError } from "../../domain/rejection.ts";
import { incident } from "../../diagnostics.ts";
import { ZodError } from "zod";

export async function readJson<T>(read: () => Promise<T>) {
  try {
    return await read();
  } catch (error) {
    if (error instanceof SyntaxError)
      throw new PublicError("Check what you entered and try again.");
    throw error;
  }
}
export function requestFailed(
  cause: unknown,
  res: ServerResponse,
  reply: (code: number, data: unknown) => void,
) {
  const error =
    cause instanceof ZodError
      ? new PublicError("Check what you entered and try again.")
      : cause;
  const known = error instanceof PublicError;
  const failure = known
    ? { code: error.code, error: error.message }
    : {
        ...incident("http", error),
        error: "The server couldn't complete the request. Try again.",
      };
  if (res.headersSent || res.destroyed) return res.destroy();
  reply(known ? (error.code === "case_missing" ? 404 : 400) : 500, failure);
}
