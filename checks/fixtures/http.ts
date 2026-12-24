import { IncomingMessage } from "node:http";
import { Socket } from "node:net";
import assert from "node:assert/strict";
import { z } from "zod";

export function requestMessage(method: string, address = "127.0.0.1") {
  const socket = new Socket();
  Object.defineProperty(socket, "remoteAddress", { value: address });
  const request = new IncomingMessage(socket);
  request.method = method;
  return request;
}

export function requestJSON(options?: RequestInit): unknown {
  assert.ok(typeof options?.body === "string");
  return JSON.parse(options.body);
}

const configProvider = z.looseObject({
  id: z.string(),
  available: z.boolean(),
  models: z.array(z.string()).optional(),
});

export const configBody = z.looseObject({
  providers: z.array(configProvider),
  searchProviders: z.array(configProvider),
  cases: z.array(z.looseObject({ id: z.string() })),
});

export const caseBody = z.looseObject({
  id: z.string(),
  start: z.string().optional(),
  status: z.string(),
  modelId: z.string().optional(),
  searchProvider: z.string().optional(),
  benchmark: z.literal(true).optional(),
  sampleId: z.string().optional(),
  events: z.array(
    z.looseObject({
      type: z.string(),
      original: z.string().optional(),
      time: z.string().optional(),
      place: z.string().optional(),
    }),
  ),
});

export async function responseJSON(response: Response): Promise<unknown> {
  return response.json();
}
