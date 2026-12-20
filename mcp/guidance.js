import { routes } from "../live/decisions.js";
const guides = {
  decompose:
    "Treat the initial split as provisional. Check each proposition separately. When evidence changes what can be tested, record the revised propositions and what prompted them. Keep dates and locations learned later in findings. Preserve exact spans, attribution and scope. Separate the alleged event from the existence of this wording. Identify leads worth opening. A demo is not proof of public circulation.",
  "trace-origin":
    "Trace the earliest documented copy and the underlying event separately. Look for first-party material in local language. Record dates as bounds unless origin is documented. For a published check or citation use citation.",
  "follow-citations":
    "Open the citing page. Record its method and scope. Follow each decisive reference to its target. Attribute the analysis to the checker and register the target URL on the next decision. Use media for a recording, blocked for failed access, overlap for shared reporting. A published rating never ends the search.",
  "verify-media":
    "Check authorship, edits, frame timestamp, audio and surrounding context using available tools. Distinguish frames, transcript, caption and actual playback. Never say you watched footage from a snippet. If blocked, use blocked with the exact URL.",
  "recover-source":
    "Try the credited publisher, original broadcast, official transcript, public embed or archive. Use targeted web queries. Record failures explicitly. Preserve access restrictions. Revisit the original question with any replacement evidence.",
  "check-independence":
    "Compare attribution chains. Count a shared account once. Identify any distinct analysis or independent observation. Preserve the link between publications.",
  reconstruct:
    "Order dated observations, distinguish the actual event from later representations and explain what changed. Separate edits from inference. Do not infer causation or intent from timing.",
  challenge:
    "Record a provisional verdict. Seek the strongest contrary account and test it against independent evidence. Reopen a thread if a missing premise could change the result.",
  audit:
    "Does the evidence expose a distinction the current propositions miss? Separate events from implied duties or causes. If the split changes, revisit the evidence for each part, challenge the revised findings and repeat the audit before ready. Check each quotation against the opened source, dates and geographic scope. Identify evidence still known only through a checker. If a decisive reference remains unexplored, revisit it and challenge again. Separate unresolved origin from claim status.",
  report:
    "Write a short self-contained explanation in the reader’s language. Lead with the scoped answer, reconstruct what happened and explain documented differences. Cite the material alongside relevant published fact checks. Name each check's contribution and dependencies. Keep indirect findings attributed, identify unanswered questions and never adopt a rating by counting checks. Record the brief as previous when calling finish before returning the structured result.",
};
export function guidance({ event }, language = "the reader’s language") {
  const skill = routes[event];
  const instruction = skill
    ? skill + " – " + guides[skill]
    : event === "leave"
      ? "Open, switch or reopen a thread."
      : "Report recorded. Return the structured result.";
  return (
    instruction +
    " Write every public note, reason, observation and report sentence in " +
    language +
    ". Search in any relevant language and keep quotes verbatim."
  );
}
