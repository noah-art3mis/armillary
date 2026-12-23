import { join } from "node:path";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/chord/context";
import {
  Harness,
  createRegistry,
  defineExtension,
  GenerationTask,
  hook,
  LiveDoc,
} from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";
import { tools } from "./tools.js";
import { append } from "../../domain/investigation.js";
import { identity } from "../openrouter/index.js";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai";
import { followUp } from "../../domain/history.js";
import { instructions } from "./prompt.js";

// Apply the threshold at dispatch, including retries. A provider only
// reports final model cost after a turn, so a turn can cross the threshold.
function guarded(models, session) {
  const gate = (model, context, options) => {
    if (!session.pausing && !session.exhausted && session.canSpend(0)) {
      if (session.state.provider === "openrouter") {
        if (session.state.modelPending) session.state.uncertain = true;
        session.state.modelPending = true;
        session.save();
      }
      delete session.providerStatus;
      const request = {
        ...options,
        onResponse(response, providerModel) {
          session.providerStatus = response.status;
          return options?.onResponse?.(response, providerModel);
        },
      };
      return models.streamSimple(
        model,
        context,
        followUp(session.state.events)
          ? { ...request, toolChoice: "none" }
          : request,
      );
    }
    if (!session.pausing) session.exhausted = true;
    const output = createAssistantMessageEventStream();
    const zero = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
    output.push({
      type: "error",
      reason: "aborted",
      error: {
        role: "assistant",
        api: model.api,
        model: model.id,
        provider: model.provider,
        content: [],
        timestamp: Date.now(),
        stopReason: "aborted",
        usage: { ...zero, totalTokens: 0, cost: { ...zero, total: 0 } },
      },
    });
    return output;
  };
  return new Proxy(models, {
    get(target, key) {
      if (key === "streamSimple") return gate;
      const value = target[key];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

export async function runtime(session, connection, dir) {
  const { state, save } = session;
  const registry = createRegistry();
  registry.install(
    defineExtension({
      name: "investigator",
      tools: tools(session),
      hooks: [
        hook(GenerationTask, {
          afterResponse(message) {
            if (session.state?.modelPending && message.stopReason === "aborted")
              state.uncertain = true;
            delete state.modelPending;
            const cost = message.usage.cost.total;
            if (
              state.provider === "openrouter" &&
              !message.usage.cost.totalFromProvider &&
              !cost &&
              message.stopReason !== "aborted"
            )
              state.uncertain = true;
            state.modelCost += cost;
            state.tokens += message.usage.totalTokens;
            const text = message.content
              .filter((p) => p.type === "text")
              .map((p) => p.text)
              .join("\n")
              .trim();
            const question = followUp(state.events);
            if (
              text &&
              state.events.at(-1)?.type !== "report" &&
              (!question || message.stopReason === "stop")
            )
              append(state, {
                type: "note",
                title: question ? "Answer" : "Investigator",
                detail: text,
                parent: question?.id ?? "claim",
              });
            save();
          },
        }),
      ],
    }),
  );
  const harness = await Harness.open(
    await openNodeSqliteStorage(join(dir, "runtime.sqlite")),
    {
      models: guarded(connection.models, session),
      registry,
      identity,
      settings: {
        compaction: { enabled: false },
        steeringMode: "all",
        toolExecution: "parallel",
      },
    },
    ctx,
  );
  const root = await harness.root(ctx, {
    agent: { model: connection.model, instructions },
  });
  async function submit(content, steer = false, requestId) {
    return root.submit(
      {
        type: "input",
        content,
        requestId,
        whenBusy: "steer",
        ...(steer ? { whenIdle: "reject" } : {}),
      },
      ctx,
    );
  }
  return {
    submit,
    close: () => harness.close(ctx),
    async run(input) {
      if (input) {
        await submit(input.content, false, input.requestId);
        delete state.pendingInput;
        save();
      }
      harness.resume();
      await root.waitForIdle(ctx);
      const live = await harness.snapshot(LiveDoc, root.id, ctx);
      if (live.runFailure) throw Error("Investigation turn failed");
    },
  };
}
