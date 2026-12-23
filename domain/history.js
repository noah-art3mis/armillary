// Keep the original event stream and numbering for replay. Older sessions
// sometimes recorded a second report underneath a conversational question.
export function partition(events) {
  const conversation = new Set(),
    investigation = [];
  let reported = false,
    answering = false;
  for (const e of events) {
    const message = e.actor === "user" && e.type === "message";
    if (e.actor === "user")
      answering = message && e.intent === "question" && !e.duringRun;
    const linkedAnswer =
      e.type === "note" &&
      e.actor === "investigator" &&
      conversation.has(e.parent);
    const separate = reported && answering;
    const chat =
      message ||
      linkedAnswer ||
      (separate && ["question", "report"].includes(e.type)) ||
      (answering &&
        e.type === "note" &&
        e.actor === "investigator" &&
        e.title === "Investigator");
    if (chat && e.id) conversation.add(e.id);
    if (linkedAnswer) answering = false;
    if (chat || separate) continue;
    investigation.push(e);
    if (e.type === "report" && !["stopped", "outdated"].includes(e.status))
      reported = true;
  }
  const verdict = investigation.findLast(
    (e) => e.type === "report" && !["stopped", "outdated"].includes(e.status),
  );
  return { conversation, investigation, verdict };
}

export function followUp(events) {
  const last = events.findLast((e) => e.actor === "user");
  if (last?.intent !== "question" || last.duringRun) return;
  if (
    !events.some(
      (e) =>
        e.parent === last.id && e.type === "note" && e.actor === "investigator",
    )
  )
    return last;
}

export function completion(events) {
  return partition(events).investigation.some(
    (e) =>
      e.type === "report" && e.status !== "stopped" && e.status !== "outdated",
  )
    ? "done"
    : "incomplete";
}

// Project pre-existing rejected calls without changing saved IDs or original files.
export function restoreHistory(state) {
  const rejected = new Set(),
    inactive = new Set();
  for (const e of state.events) {
    if (
      e.type === "gap" &&
      e.actor === "reader" &&
      /^Unable to complete (record|classify|quote|read|search|prior)$/.test(
        e.title,
      )
    ) {
      e.type = "execution";
    }
    if (e.type === "execution") rejected.add(e.id);
    if (e.type === "report" && e.links?.some((id) => rejected.has(id))) {
      e.type = "execution";
      e.title = "Report cited a rejected action";
      rejected.add(e.id);
    }
    if (
      ["stopped", "outdated", "pending", "failed", "interrupted"].includes(
        e.status,
      )
    ) {
      inactive.add(e.id);
    } else if (
      inactive.has(e.parent) ||
      e.checks?.some((c) => inactive.has(c.target)) ||
      e.resolves?.some((id) => inactive.has(id)) ||
      e.links?.some((id) => inactive.has(id))
    ) {
      inactive.add(e.id);
      if (
        ["observation", "assertion", "gap", "finding", "report"].includes(
          e.type,
        )
      )
        e.status = "outdated";
    }
  }
  if (state.status === "done") state.status = completion(state.events);
  return state;
}
