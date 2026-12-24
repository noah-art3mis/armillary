import type { Models, ModelsSimpleStreamOptions } from "@earendil-works/pi-ai";
import type { Session, Connection } from "../../application/session.ts";
import type { Input } from "../../domain/events.ts";
export type PiConnection = Connection & {
  models: Models;
  model: { provider: string; modelId: string };
};
import { followUp } from "../../domain/history.ts";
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
import { tools } from "./tools.ts";
import { beginTurn, recordTurn } from "../../domain/turn.ts";
import { identity } from "../openrouter/index.ts";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai";
import { instructions } from "./prompt.ts";

// Apply the threshold at dispatch, including retries. A provider only
// reports final model cost after a turn, so a turn can cross the threshold.
function guarded(models: Models, session: Session) {
  const gate: Models["streamSimple"] = (model, context, options) => {
    if (!session.pausing && !session.exhausted && session.canSpend(0)) {
      if (session.metered) {
        beginTurn(session.state);
        session.save();
      }
      delete session.providerStatus;
      const request: ModelsSimpleStreamOptions = {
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
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

export async function runtime(
  session: Session,
  connection: PiConnection,
  dir: string,
) {
  const { state, save } = session;
  const registry = createRegistry();
  registry.install(
    defineExtension({
      name: "investigator",
      tools: tools(session),
      hooks: [
        hook(GenerationTask, {
          afterResponse(message) {
            const text = message.content
              .filter((p) => p.type === "text")
              .map((p) => p.text)
              .join("\n")
              .trim();
            recordTurn(state, {
              text,
              cost: message.usage.cost.total,
              tokens: message.usage.totalTokens,
              receipted: message.usage.cost.totalFromProvider,
              metered: session.metered,
              aborted: message.stopReason === "aborted",
              complete: message.stopReason === "stop",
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
  async function submit(content: string, steer = false, requestId?: string) {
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
    steer: (content: string) => submit(content, true),
    close: () => harness.close(ctx),
    async run(input?: Input) {
      if (input) {
        await submit(input.content, false, input.requestId);
        delete state.pendingInput;
        save();
      }
      harness.resume();
      await root.waitForIdle(ctx);
      const live = await harness.snapshot(LiveDoc, root.id, ctx);
      if (live!.runFailure) throw Error("Investigation turn failed");
    },
  };
}
