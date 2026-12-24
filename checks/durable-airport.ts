// Offline prototype. Only the model and source reads are scripted.
// Pi runs the tool round and stores the conversation and case in SQLite.
import type { Context as ExecutionContext } from "@earendil-works/chord/context";
import type {
  AssistantMessage,
  Context,
  Message,
  Model,
} from "@earendil-works/pi-ai";
import { stat } from "node:fs/promises";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import {
  createModels,
  createAssistantMessageEventStream,
} from "@earendil-works/pi-ai";
import {
  ROOT_CONVERSATION_ID,
  Harness,
  createRegistry,
  defineDoc,
  defineExtension,
  defineTool,
} from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";
import airport from "../fixtures/airport.json" with { type: "json" };

const { claim, log } = airport;
type SourceId = "bulletin" | "log";
type ReadRequest = {
  id: SourceId;
  thread: string;
  date: string;
  purpose: string;
};
type InputEvent =
  | { type: "start"; claim: string; requests: ReadRequest[] }
  | { type: "correct"; date: string }
  | { type: "stop"; thread: string };
type AirportEvent =
  | InputEvent
  | (ReadRequest & { type: "interrupted" | "blocked" })
  | (ReadRequest & { type: "result"; quote: string });
type History = {
  events: AirportEvent[];
  reads: Record<
    string,
    { id: SourceId; output?: string; interrupted?: boolean }
  >;
};
type Options = {
  read: (id: SourceId, context: ExecutionContext) => unknown;
  onTurn: (messages: Message[]) => void;
  onResult: (id: SourceId) => unknown;
  readOnly?: boolean;
  repeatStoppedRequest?: boolean;
};
const requests: ReadRequest[] = [
  {
    id: "bulletin",
    thread: "cargo",
    date: "12 May",
    purpose: "Check whether the closure covered cargo flights.",
  },
  {
    id: "log",
    thread: "operations",
    date: "12 May",
    purpose: "Check which flights actually departed.",
  },
];
const sources = {
  log: log.quote,
  bulletin:
    "The passenger terminal is closed on 12 May. Cargo operations are exempt.",
};

const investigation = defineDoc<History>({
  kind: "airport.history",
  version: 1,
  scope: "conversation",
  history: "latest",
  fork: "initial",
  initial: () => ({ events: [], reads: {} }),
  checkpointWhen: () => false,
});

function project(history: AirportEvent[]) {
  const date = history.findLast((e) => e.type === "correct")?.date ?? "12 May";
  const stopped = history.filter((e) => e.type === "stop").map((e) => e.thread);
  const results = history
    .filter((e) => e.type === "result")
    .map((e) => ({
      ...e,
      status: stopped.includes(e.thread)
        ? "stopped"
        : e.date === date
          ? "current"
          : "outdated",
    }));
  return { history, date, stopped, results };
}

const model: Model<"openai-completions"> = {
  id: "airport",
  provider: "fixture",
  api: "openai-completions",
  name: "Recorded airport",
  contextWindow: 0,
  maxTokens: 0,
  baseUrl: "",
  reasoning: false,
  input: ["text"],
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
};
function recordedModels(
  onTurn: Options["onTurn"],
  repeatStoppedRequest: boolean,
) {
  return Object.assign(createModels(), {
    getModel: () => model,
    streamSimple(_: Model<"openai-completions">, { messages }: Context) {
      onTurn(messages);
      const turn = messages.filter((m) => m.role === "assistant").length;
      const first = turn === 0;
      const content: AssistantMessage["content"] = first
        ? requests.map((args) => ({
            type: "toolCall",
            id: args.id,
            name: "read_source",
            arguments: args,
          }))
        : turn === 1 && repeatStoppedRequest
          ? [
              {
                type: "toolCall",
                id: "retry-cargo",
                name: "read_source",
                arguments: { ...requests[0], date: "13 May" },
              },
            ]
          : [
              {
                type: "text",
                text: "The records concern 12 May. They cannot establish what happened on 13 May.",
              },
            ];
      const reason = content[0].type === "toolCall" ? "toolUse" : "stop";
      const stream = createAssistantMessageEventStream();
      stream.push({
        type: "done",
        reason,
        message: {
          role: "assistant",
          content,
          api: model.api,
          provider: model.provider,
          model: model.id,
          timestamp: Date.now(),
          stopReason: reason,
          usage: {
            ...model.cost,
            totalTokens: 0,
            cost: { ...model.cost, total: 0 },
          },
        },
      });
      return stream;
    },
  });
}

export async function openAirport(
  path: string,
  {
    read,
    onTurn,
    onResult,
    readOnly = false,
    repeatStoppedRequest = false,
  }: Options,
) {
  const registry = createRegistry();
  const tool = defineTool({
    name: "read_source",
    description: "Read a fictional airport record.",
    parameters: {
      type: "object",
      properties: Object.fromEntries(
        Object.keys(requests[0]).map((key) => [key, { type: "string" }]),
      ),
      required: Object.keys(requests[0]),
    },
    // Re-enter the wrapper on recovery, never the source read itself.
    replay: "safe",
    async execute(args, api, context) {
      if (
        typeof args !== "object" ||
        args === null ||
        !("id" in args) ||
        (args.id !== "bulletin" && args.id !== "log") ||
        !("thread" in args) ||
        typeof args.thread !== "string" ||
        !("date" in args) ||
        typeof args.date !== "string" ||
        !("purpose" in args) ||
        typeof args.purpose !== "string"
      )
        throw Error("Invalid recorded source arguments");
      const request: ReadRequest = {
        id: args.id,
        thread: args.thread,
        date: args.date,
        purpose: args.purpose,
      };
      const key = String(api.taskId);
      const previous = await api.commit(async (tx) => {
        const state = await tx.doc(investigation, api.conversationId);
        const prior = state.reads[key];
        if (prior) {
          if (prior.output === undefined && !prior.interrupted) {
            state.events.push({ type: "interrupted", ...request });
            prior.interrupted = true;
          }
          return { ...prior };
        }
        if (project(state.events).stopped.includes(request.thread)) {
          state.events.push({ type: "blocked", ...request });
          state.reads[key] = { id: request.id, output: "stopped" };
          return { output: "stopped" };
        }
        state.reads[key] = { id: request.id };
      }, context);
      if (previous) {
        if (previous.output === undefined)
          throw Error(
            "Interrupted before saving " + request.id + ". Outcome unknown.",
          );
        return { output: [{ type: "text", text: previous.output }] };
      }
      await read(request.id, context);
      const quote = sources[request.id];
      const output = await api.commit(async (tx) => {
        const state = await tx.doc(investigation, api.conversationId);
        state.events.push({ type: "result", ...request, quote });
        const result = project(state.events).results.at(-1);
        if (!result) throw Error("Airport result was not recorded");
        const { status } = result;
        state.reads[key].output = status === "current" ? quote : status;
        return state.reads[key].output;
      }, context);
      await onResult(request.id);
      return { output: [{ type: "text", text: output }] };
    },
  });
  registry.install(defineExtension({ name: "airport", tools: [tool] }));
  // Pi initializes SQLite even for a read-only harness. Do not create
  // a missing case just because someone asked to view it.
  if (readOnly) await stat(path);
  const harness = await Harness.open(
    await openNodeSqliteStorage(path),
    {
      readOnly,
      models: recordedModels(onTurn, repeatStoppedRequest),
      registry,
      settings: { toolExecution: "parallel", steeringMode: "all" },
    },
    ctx,
  );
  const root = readOnly
    ? await harness.conversation(ROOT_CONVERSATION_ID, ctx)
    : await harness.root(ctx, {
        agent: { model: { provider: model.provider, modelId: model.id } },
      });
  if (!root) {
    await harness.close(ctx);
    throw Error("No airport investigation");
  }
  // Admitting an input also wakes Pi. Only Start or Resume may do that.
  let active = false;
  const conversation = root;
  async function input(event: InputEvent, content: string) {
    if (event.type !== "start" && !active)
      throw Error("Resume before giving instructions");
    return conversation.commit(async (tx) => {
      const { events } = await tx.doc(investigation, conversation.id);
      if (event.type === "start" && events.length)
        throw Error("Case already started");
      const id = await conversation.admit(tx, {
        type: "input",
        content,
        whenBusy: "steer",
      });
      events.push(event);
      return id;
    }, ctx);
  }
  return {
    async resume() {
      harness.resume();
      active = true;
      await root.waitForIdle(ctx);
    },
    async start() {
      const id = await input({ type: "start", claim, requests }, claim);
      active = true;
      const run = await harness.submission(id, ctx);
      if (!run) throw Error("Airport submission was not recorded");
      return { wait: () => run.wait(ctx) };
    },
    correct: (date: string) =>
      input({ type: "correct", date }, "I meant " + date),
    stop: (thread: string) =>
      input({ type: "stop", thread }, "Stop checking " + thread),
    async snapshot() {
      return project(
        (await harness.snapshot(investigation, root.id, ctx))?.events ?? [],
      );
    },
    close: () => harness.close(ctx),
  };
}
