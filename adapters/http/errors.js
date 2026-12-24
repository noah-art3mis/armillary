import { PublicError } from "../../domain/rejection.ts";
import { incident } from "../../diagnostics.js";
import { ZodError } from "zod";

export async function readJson(read) {
  try {
    return await read();
  } catch (error) {
    if (error instanceof SyntaxError)
      throw new PublicError("Check what you entered and try again.");
    throw error;
  }
}
export function requestFailed(error, res, reply) {
  if (error instanceof ZodError)
    error = new PublicError("Check what you entered and try again.");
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
