import type { Session, Reviews, Decision } from "./session.ts";
import type {
  InvestigationEvent as Event,
  EventInput,
  Investigation,
  Objection,
  Review,
} from "../domain/events.ts";
import type { Controls } from "./operations.ts";
type Assessment = {
  objections: Objection[];
  detail?: string;
  needsReview?: boolean;
};
type Decide = <K extends keyof Reviews>(
  stage: K,
  data: object,
) => Promise<Reviews[K]>;
import { active } from "../domain/dependencies.ts";
import { isObservation } from "../domain/premises.ts";
import { append } from "./events.ts";
import { record } from "../domain/investigation.ts";
import { validateAssessment } from "../domain/frames.ts";
import { partition } from "../domain/history.ts";
import { startTurn, receiveTurn } from "./turns.ts";
import { PublicError } from "../domain/rejection.ts";
import { admitWork } from "./run.ts";

// Include contrary observations as well as the proposed report's own chain.
// Only the reviewer sees the original text. Never persist a copy in a note.
function reviewInput(
  { current, investigation, byId }: ReturnType<typeof partition>,
  documents: Investigation["documents"],
) {
  const evidence = [],
    sources: Record<string, object> = {},
    findings: Record<string, Event<"finding">> = {};
  // A correction can invalidate its own target without losing its meaning.
  const included = new Set(current);
  for (const e of investigation) {
    if (!included.has(e) && !(e.actor === "user" && active(e))) continue;
    if (e.type === "source") {
      const { id, title, url, origin, publishedDate, dateWarning } = e;
      evidence.push({
        id,
        title,
        type: e.type,
        url,
        origin,
        publishedDate,
        dateWarning,
      });
      continue;
    }
    if (
      !isObservation(e) &&
      ![
        "claim",
        "question",
        "instruction",
        "correction",
        "assertion",
        "gap",
        "finding",
      ].includes(e.type)
    )
      continue;
    if (e.type === "finding") findings[e.id] = e;
    evidence.push(e);
    if (isObservation(e) && !sources[e.parent]) {
      const doc = documents[e.parent];
      sources[e.parent] = {
        text: byId.get(e.parent)!.detail,
        pages: doc?.pages,
        regions: doc?.regions,
      };
    }
  }
  return { evidence, sources, findings };
}

async function assess(
  decide: Decide,
  draft: EventInput<"report">,
  inputs: ReturnType<typeof reviewInput>,
  previous?: Review,
): Promise<Assessment> {
  const { evidence, sources, findings } = inputs;
  const context = { draft, evidence, sources };
  if (previous?.blocked) {
    const { decisions, change } = await decide("repair", {
      ...context,
      objections: previous.objections,
      previousDraft: previous.draft,
    });
    const repair = verified(previous.objections, decisions);
    const needsReview =
      previous.needsReview ||
      previous.draft.classification !== draft.classification ||
      previous.draft.parent !== draft.parent ||
      JSON.stringify(previous.draft.links) !== JSON.stringify(draft.links) ||
      change !== "editorial";
    if (repair.objections.length || !needsReview)
      return { ...repair, needsReview };
  }
  const objections = [];
  const ids = Object.keys(findings);
  if (ids.length) {
    const { checks } = await decide("fidelity", {
      findings,
      evidence: evidence.filter((e) => e.type !== "finding"),
      sources,
    });
    if (
      Object.keys(checks).length !== ids.length ||
      ids.some((id) => !Object.hasOwn(checks, id))
    )
      throw Error("Incomplete source check");
    for (const id of ids)
      if (!checks[id].faithful)
        objections.push({ reason: "[" + id + "] " + checks[id].reason });
  }
  const challenge = await decide("challenge", { draft, evidence });
  objections.push(...challenge.objections);
  if (!objections.length) return { objections };
  const { decisions } = await decide("verify", { ...context, objections });
  return verified(objections, decisions);
}

function verified(objections: Objection[], decisions: Decision[]) {
  if (decisions.length !== objections.length)
    throw Error("Incomplete verification");
  const confirmed = [],
    explanations = [];
  for (const [index, objection] of objections.entries()) {
    const decision = decisions[index];
    if (decision.confirmed) confirmed.push(objection);
    explanations.push(
      objection.reason,
      (decision.confirmed ? "Confirmed" : "Dismissed") +
        " – " +
        decision.reason,
    );
  }
  return { objections: confirmed, detail: explanations.join("\n") };
}

export async function reviewReport(
  session: Session,
  draft: EventInput<"report">,
  { reserve, finish }: Controls,
) {
  const { state, signal } = session;
  const history = partition(state.events);
  validateAssessment(history, draft);
  if (session.reviewUnavailable)
    throw new PublicError("Resume the investigation to retry the review.");
  if (session.reviewing)
    throw new PublicError("A report is already under review.");
  const inputs = reviewInput(history, state.documents);
  const latest = () =>
    state.events.findLast(
      (e) =>
        e.type !== "execution" &&
        (e.type !== "note" || e.actor !== "investigator"),
    );
  const reviewed = state.events.findLast((e) => e.review);
  const previous = reviewed?.review && {
    ...reviewed.review,
    needsReview: reviewed.review.needsReview || reviewed !== latest(),
  };
  const note = append(state, {
    type: "note",
    actor: "reviewer",
    parent: draft.parent,
    status: "pending",
    title: "Reviewing report",
  });
  // A user can steer a case while the independent calls are in flight.
  const changed = () => latest() !== note || note.status !== "pending";
  session.reviewing = true;
  let phase = "reserve";
  try {
    reserve(note);
    const decision: Decide = async (stage, data) => {
      phase = stage;
      signal.throwIfAborted();
      if (changed()) throw Error("Evidence changed");
      if (!admitWork(session, 0)) throw Error("Review paused");
      startTurn(session);
      const result = await session.review!(stage, data, signal, (receipt) =>
        receiveTurn(session, receipt),
      );
      signal.throwIfAborted();
      return result;
    };
    const assessment = await assess(decision, draft, inputs, previous);
    if (changed() || session.stopReason) throw Error("Review interrupted");
    const blocked = assessment.objections.length > 0;
    note.status = "complete";
    note.review = {
      draft,
      objections: assessment.objections,
      needsReview: assessment.needsReview,
      blocked,
    };
    note.title = blocked ? "Report needs revision" : "Report reviewed";
    note.detail = assessment.detail ?? "No material objections.";
    if (blocked) {
      return finish(
        {
          error: note.detail,
          action: "Repair confirmed objections and resubmit the report.",
        },
        true,
      );
    }
    return finish(record(state, draft, new Date().toISOString()));
  } catch (error) {
    if (state.modelPending) {
      state.uncertain = true;
      delete state.modelPending;
    }
    const retry = changed() || signal.aborted || session.stopReason;
    if (!retry) {
      session.diagnostics.incident("review_" + phase, error);
      session.reviewUnavailable = true;
    }
    if (note.status === "pending")
      note.status = retry ? "interrupted" : "failed";
    note.title = "Report review interrupted";
    note.detail = retry
      ? "Check the latest evidence before submitting a new report."
      : "Resume the investigation to retry the review.";
    return finish({ error: note.detail }, true);
  } finally {
    session.reviewing = false;
  }
}
