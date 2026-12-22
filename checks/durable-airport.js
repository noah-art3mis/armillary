// Offline prototype. Only the model and source reads are scripted.
// Pi runs the tool round and stores the conversation and case in SQLite.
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
import airport from "./fixtures/airport.json" with { type: "json" };

const claim = airport.find(([name]) => name === "record_claim")[1].quote;
const log = airport.find(([name]) => name === "record_passage")[1];
const requests = [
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

const investigation = defineDoc({
  kind: "airport.history",
  version: 1,
  scope: "conversation",
  history: "latest",
  fork: "initial",
  initial: () => ({ events: [], reads: {} }),
  checkpointWhen: () => false,
});

function project(history) {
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

const model = {
  id: "airport",
  provider: "fixture",
  api: "openai-completions",
  name: "Recorded airport",
  contextWindow: 0,
  reasoning: false,
  input: ["text"],
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
};
function recordedModels(onTurn, repeatStoppedRequest) {
  return Object.assign(createModels(), {
    getModel: () => model,
    streamSimple(_, { messages }) {
      onTurn(messages);
      const turn = messages.filter((m) => m.role === "assistant").length;
      const first = turn === 0;
      const content = first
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
  path,
  { read, onTurn, onResult, readOnly = false, repeatStoppedRequest = false },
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
      const key = String(api.taskId);
      const previous = await api.commit(async (tx) => {
        const state = await tx.doc(investigation, api.conversationId);
        const prior = state.reads[key];
        if (prior) {
          if (prior.output === undefined && !prior.interrupted) {
            state.events.push({ type: "interrupted", ...args });
            prior.interrupted = true;
          }
          return { ...prior };
        }
        if (project(state.events).stopped.includes(args.thread)) {
          state.events.push({ type: "blocked", ...args });
          state.reads[key] = { id: args.id, output: "stopped" };
          return { output: "stopped" };
        }
        state.reads[key] = { id: args.id };
      }, context);
      if (previous) {
        if (previous.output === undefined)
          throw Error(
            "Interrupted before saving " + args.id + ". Outcome unknown.",
          );
        return { output: [{ type: "text", text: previous.output }] };
      }
      await read(args.id, context);
      const quote = sources[args.id];
      const output = await api.commit(async (tx) => {
        const state = await tx.doc(investigation, api.conversationId);
        state.events.push({ type: "result", ...args, quote });
        const status = project(state.events).results.at(-1).status;
        state.reads[key].output = status === "current" ? quote : status;
        return state.reads[key].output;
      }, context);
      await onResult(args.id);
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
  async function input(event, content) {
    if (event.type !== "start" && !active)
      throw Error("Resume before giving instructions");
    return root.commit(async (tx) => {
      const { events } = await tx.doc(investigation, root.id);
      if (event.type === "start" && events.length)
        throw Error("Case already started");
      const id = await root.admit(
        tx,
        { type: "input", content, whenBusy: "steer" },
        ctx,
      );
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
      return { wait: () => run.wait(ctx) };
    },
    correct: (date) => input({ type: "correct", date }, "I meant " + date),
    stop: (thread) =>
      input({ type: "stop", thread }, "Stop checking " + thread),
    async snapshot() {
      return project(
        (await harness.snapshot(investigation, root.id, ctx)).events,
      );
    },
    close: () => harness.close(ctx),
  };
}
