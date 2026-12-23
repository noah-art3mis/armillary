import { review } from "./review.js";
import { followUp } from "./history.js";
import { classifications } from "../classifications.js";
import { validateReferences } from "./premises.js";
import { defineTool } from "@earendil-works/pi-durable";
import { append, node, register } from "./store.js";
import { searchCost, readCost } from "./research/index.js";

const text = { type: "string", minLength: 1 };
const choice = (...values) => ({ type: "string", enum: values });
const links = { type: "array", items: text };
export function awaitingIntent(state) {
  return state.events.find(
    (e) => e.type === "message" && e.actor === "user" && !e.intent,
  );
}
function classify(state, args) {
  const event = awaitingIntent(state);
  if (!event || event.id !== args.message) {
    const kind =
      state.events.find((e) => e.id === args.message)?.type ?? "unknown";
    throw Error(
      args.message +
        " (" +
        kind +
        "): " +
        (event
          ? "Classify pending message " + event.id + " first."
          : "There is no pending message. Continue without classifying."),
    );
  }
  event.intent = args.intent;
  if (args.intent !== "question") event.type = args.intent;
  if (args.intent === "correction") {
    revise(state, event.parent, "outdated");
    // A read may have finished while its user's message waited for steering.
    const related = affected(state, event.parent);
    for (const e of state.events.slice(state.events.indexOf(event) + 1)) {
      if (
        related.has(e.id) &&
        ["source", "lead", "passage"].includes(e.type) &&
        e.status !== "stopped"
      )
        e.status = "outdated";
    }
  }
  return event;
}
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
  inspect: [
    "Retrieve saved source text and outgoing links or full search highlights using a source or search ID. Optional focus returns lines containing the literal phrase.",
    { parent: text },
    { focus: text },
  ],
  read: [
    "Read a public HTTPS source. Use the citing source as parent when following a reference.",
    { parent: text, purpose: text, url: text },
    { focus: text },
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

export function affected(state, id) {
  const ids = new Set([id]);
  for (const event of state.events) {
    if (ids.has(event.parent) || event.links?.some((ref) => ids.has(ref)))
      ids.add(event.id);
  }
  return ids;
}
export function revise(state, target, status) {
  for (const id of affected(state, target)) {
    const event = node(state, id);
    if (status === "outdated" && event.status === "pending")
      event.status = "outdated";
    if (
      event.status !== "stopped" &&
      (status === "stopped" || ["finding", "report"].includes(event.type))
    )
      event.status = status;
  }
}
function inactive(state, item) {
  for (let e = item; e; e = e.parent && node(state, e.parent)) {
    if (["stopped", "outdated"].includes(e.status)) return e.status;
  }
}
function record(state, args) {
  if (args.type === "correction") revise(state, args.parent, "outdated");
  const event = append(state, args);
  if (event.type === "lead") event.status = "open";
  return event;
}
function toolReply(value, isError = false) {
  return { isError, output: [{ type: "text", text: JSON.stringify(value) }] };
}
function reading(source, focus) {
  if (!focus) return source;
  const { detail, ...metadata } = source;
  return {
    ...metadata,
    focus,
    matches: (detail ?? "")
      .split(/\r?\n/)
      .filter((line) => line.toLowerCase().includes(focus.toLowerCase())),
  };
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
            if (old.review) {
              const detail =
                "A previous review was interrupted. Its outcome is unknown. Submit a new draft to review again.";
              append(state, {
                type: "execution",
                failure: "review",
                parent: "claim",
                actor: "reviewer",
                title: "Review interrupted",
                detail,
              });
              return finish(detail, true);
            }
            const action = node(state, old.id);
            action.status = "interrupted";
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
            save();
            return reply;
          }
          try {
            if (session.pausing) throw Error("Investigation paused.");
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
            if (name === "inspect") {
              if (parent.type === "search" && parent.status === "complete")
                return finish({ id: parent.id, results: parent.results });
              if (parent.type !== "source")
                throw Error("Inspect a saved source or completed search.");
              return finish({
                ...reading(parent, args.focus),
                outgoing: state.events
                  .filter(
                    (e) =>
                      e.parent === parent.id &&
                      e.type === "lead" &&
                      !inactive(state, e),
                  )
                  .map(({ id, url, title }) => ({ id, url, title })),
              });
            }
            if (name === "record") {
              if (args.type === "report" && session.decide) {
                if (!args.classification)
                  throw Error("Classify the whole claim.");
                state.operations[key] = { review: true };
                save();
                const entry = await review(session, args);
                if (entry.review.blocked)
                  return finish(
                    {
                      error: entry.detail,
                      action:
                        "Repair confirmed objections and resubmit the report.",
                    },
                    true,
                  );
                validateReferences(state, args, inactive, name);
              }
              return finish(record(state, args));
            }
            if (name === "quote") {
              const doc = state.documents[parent.id];
              const exact = doc && research.verify(doc, args.quote);
              if (!exact)
                throw Error(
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
                const source = register(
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
              throw Error(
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
              return finish({
                id: pending.id,
                excludedByDate,
                results: results.map(({ text, ...result }) => result),
              });
            }
            const doc = await research.read(args.url, {
              signal,
              allowFallback: true,
              endPublishedDate: state.endPublishedDate,
              beforeFallback() {
                signal.throwIfAborted();
                if (awaitingIntent(state) || inactive(state, pending))
                  throw Error("The question changed before fallback.");
                if (session.exhausted || !session.canSpend(readCost)) {
                  session.exhausted = true;
                  throw Error("No budget for a fallback copy.");
                }
                pending.cost = readCost;
                save();
              },
            });
            pending.cost = 0;
            const source = register(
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
            return finish({
              ...reading(source, args.focus),
              outgoingCount: leads.length,
            });
          } catch (error) {
            const reason = error.message;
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
                ...(args.type === "report" &&
                  session.decide &&
                  !error.invalid &&
                  args.classification && { failure: "review" }),
                detail: reason,
                parent: parent?.id ?? "claim",
              });
              return finish(
                {
                  error: reason,
                  invalid: error.invalid,
                  retryable: !session.reviewUnavailable,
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
