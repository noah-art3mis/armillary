import { safeMessage, incident } from "../diagnostics.js";
import { PublicError } from "../domain/rejection.js";
import { followUp } from "../domain/history.js";
import { classifications } from "../classifications.js";
import { validateReferences } from "../domain/premises.js";
import { defineTool } from "@earendil-works/pi-durable";
import {
  append,
  node,
  record,
  inactive,
  classify,
  awaitingIntent,
} from "../domain/investigation.js";
import { registerSource } from "../application/sources.js";
import { searchCost, readCost } from "./research/index.js";

const text = { type: "string", minLength: 1 };
const choice = (...values) => ({ type: "string", enum: values });
const links = { type: "array", items: text };
const operations = {
  classify: [
    "Classify a pending user message by its id before acting. A correction revises the original target.",
    { message: text, intent: choice("instruction", "question", "correction") },
  ],
  record: [
    "Record a question, lead, gap, finding, correction, progress note or advisory report. Use claim as root. Findings require relation and links to premises, reports link findings or gaps. Corrections target their parent.",
    {
      parent: text,
      type: choice(
        "question",
        "lead",
        "gap",
        "finding",
        "correction",
        "note",
        "report",
      ),
      title: text,
      detail: text,
    },
    {
      links,
      classification: choice(...classifications),
      stance: text,
      relation: choice("supports", "contradicts", "context", "insufficient"),
    },
  ],
  search: [
    "Find documents for a question. Hits are leads.",
    { parent: text, purpose: text, query: text },
  ],
  read: [
    "Read a public HTTPS source. Use the citing source as parent when following a reference.",
    { parent: text, purpose: text, url: text },
  ],
  quote: [
    "Locate a verbatim passage in the saved source identified by parent.",
    { parent: text, title: text, quote: text },
  ],
  prior: [
    "Find relevant previous local cases. Supply caseId to inspect its index, and sourceId with caseId to copy a source for fresh quotation. Never reuse a verdict automatically.",
    { parent: text, purpose: text, query: text },
    { caseId: text, sourceId: text },
  ],
};

function toolReply(value, isError = false) {
  return { isError, output: [{ type: "text", text: JSON.stringify(value) }] };
}
export function tools(session) {
  const { state, research, save } = session;
  let unavailable;
  return Object.entries(operations).map(
    ([name, [description, required, extra]]) =>
      defineTool({
        name,
        description,
        parameters: {
          type: "object",
          properties: { ...required, ...extra },
          required: Object.keys(required),
          additionalProperties: false,
        },
        replay: "safe",
        async execute(args, api) {
          const key = String(api.taskId);
          const old = state.operations[key];
          // A previously recorded intent protects the external call even if the
          // process exited between response receipt and Durable's transcript commit.
          if (old) {
            if (old.reply) return old.reply;
            const action = node(state, old.id);
            action.status = "interrupted";
            if (action.cost) state.uncertain = true;
            action.detail =
              "The previous attempt was interrupted. Its outcome is unknown.";
            old.reply = toolReply(action.detail, true);
            save();
            return old.reply;
          }
          let pending;
          function finish(value, error = false) {
            const reply = toolReply(value, error);
            state.operations[key] = { reply };
            // The intent is durable. A failed checkpoint must not erase the receipt
            // or turn completed work into a rejected action. The next save includes it.
            try {
              save();
            } catch (cause) {
              (state.failures ??= []).push(
                incident("tool_save", cause, "save_failed", "reload"),
              );
            }
            return reply;
          }
          try {
            if (session.pausing) throw new PublicError("Investigation paused.");
            if (name === "classify") return finish(classify(state, args));
            const pendingMessage = awaitingIntent(state);
            if (pendingMessage)
              return finish(
                {
                  error: "Classify the user message first.",
                  message: pendingMessage,
                },
                true,
              );
            if (followUp(state.events))
              return finish(
                {
                  error:
                    "Answer this question in text using the saved record. Cite evidence IDs in brackets. Do not call tools or revise the report.",
                },
                true,
              );
            const parent = validateReferences(state, args, inactive, name);
            if (name === "record") return finish(record(state, args));
            if (name === "quote") {
              const doc = state.documents[parent.id];
              const exact = doc && research.verify(doc, args.quote);
              if (!exact)
                throw new PublicError(
                  parent.id +
                    " (" +
                    parent.type +
                    "): Use quote with a saved source ID and copy its text exactly.",
                );
              let url = doc.url;
              if (url) {
                const link = new URL(url);
                link.hash =
                  link.hash.split(":~:")[0] +
                  ":~:text=" +
                  encodeURIComponent(args.quote).replaceAll("-", "%2D");
                url = link.href;
              }
              return finish(
                append(state, {
                  ...args,
                  ...exact,
                  type: "passage",
                  url,
                  original: parent.original,
                  detail: "",
                  actor: "reader",
                }),
              );
            }
            if (name === "prior") {
              const cases = await session.recall(args);
              const event = append(state, {
                type: "note",
                title: "Earlier investigations",
                detail: args.purpose,
                parent: parent.id,
                query: args.query,
                cases: cases.map((c) => c.id),
              });
              if (args.sourceId && args.caseId) {
                const doc = await session.copy(args.caseId, args.sourceId);
                const source = registerSource(
                  state,
                  event.id,
                  doc,
                  "e" + state.events.length,
                );
                if (event.status === "stopped") source.status = "stopped";
                return finish(source);
              }
              return finish({ id: event.id, cases });
            }
            if (name === "search" && unavailable)
              return finish(unavailable, true);
            const estimate =
              state.provider === "airport"
                ? 0
                : name === "search"
                  ? searchCost
                  : 0;
            if (!session.canSpend(estimate)) {
              session.exhausted = true;
              throw new PublicError(
                "Budget reached. Ask to resume with a revised budget.",
              );
            }
            pending = append(state, {
              type: name === "search" ? "search" : "note",
              title: args.purpose,
              detail: args.query ?? args.url,
              parent: args.parent,
              query: args.query,
              url: args.url,
              status: "pending",
              actor: "reader",
              cost: estimate,
            });
            state.operations[key] = { id: pending.id };
            save();
            const signal = session.signal;
            if (name === "search") {
              const { results, cost, excludedByDate } = await research.search(
                args.query,
                {
                  signal,
                  endPublishedDate: state.endPublishedDate,
                },
              );
              pending.cost = cost;
              pending.results = results;
              if (excludedByDate) pending.excludedByDate = excludedByDate;
              pending.detail = results.length
                ? results.map((r) => r.title || r.url).join("\n")
                : "No results for this query.";
              if (pending.status === "outdated")
                return finish("The question changed during search.", true);
              if (pending.status === "stopped")
                return finish("This thread is stopped.", true);
              pending.status = "complete";
              return finish(pending);
            }
            const doc = await research.read(args.url, {
              signal,
              allowFallback: true,
              endPublishedDate: state.endPublishedDate,
              beforeFallback() {
                signal.throwIfAborted();
                if (awaitingIntent(state) || inactive(state, pending))
                  throw new PublicError(
                    "The question changed before fallback.",
                  );
                if (session.exhausted || !session.canSpend(readCost)) {
                  session.exhausted = true;
                  throw new PublicError("No budget for a fallback copy.");
                }
                pending.cost = readCost;
                save();
              },
            });
            pending.cost = 0;
            const source = registerSource(
              state,
              pending.id,
              doc,
              "source-" + pending.id,
            );
            if (["stopped", "outdated"].includes(pending.status)) {
              source.status = pending.status;
              return finish("This thread is stopped.", true);
            }
            pending.status = "complete";
            const leads = (doc.links ?? [])
              .filter((link) => !state.events.some((e) => e.url === link.url))
              .map((link) =>
                append(state, {
                  type: "lead",
                  parent: source.id,
                  status: "open",
                  actor: "reader",
                  url: link.url,
                  title: link.label || link.url,
                  detail: "Linked from " + source.title,
                }),
              );
            return finish({ ...source, outgoing: leads });
          } catch (error) {
            const reason = session.pausing
              ? "Investigation paused."
              : safeMessage(name, error);
            if (pending) {
              pending.status = inactive(state, pending) ?? "failed";
              if (error.uncertain) state.uncertain = true;
              pending.cost = error.cost ?? (error.uncertain ? pending.cost : 0);
              pending.detail =
                reason + (error.uncertain ? " Charge unconfirmed." : "");
            }
            if (!pending) {
              const parent = state.events.find(
                (e) => e.id === args.parent && e.type !== "execution",
              );
              append(state, {
                type: "execution",
                actor: "reader",
                title: "Rejected " + name,
                detail: reason,
                parent: parent?.id ?? "claim",
              });
              return finish(
                {
                  error: reason,
                  invalid:
                    error instanceof PublicError ? error.invalid : undefined,
                  retryable: true,
                },
                true,
              );
            }
            if (error.code === "EXA_UNCONFIGURED") {
              unavailable = {
                error: reason,
                retryable: false,
                action:
                  "Do not retry search or Exa extraction until configured. You can still read public URLs directly and use supplied material. Record any remaining gaps.",
              };
              return finish(unavailable, true);
            }
            return finish(reason, true);
          }
        },
      }),
  );
}
