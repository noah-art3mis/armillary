import { join } from "node:path";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { feed } from "../live/feed.js";
import { archive } from "../live/archive.js";
import { needsRevision } from "../live/report.js";
import { decisionSchema } from "../live/decisions.js";
import { spawn } from "node:child_process";
function openGraph(link) {
  const exe = process.env.ARMILLARY_BROWSER;
  const [command, ...args] = exe
    ? [exe]
    : process.platform === "darwin"
      ? ["open"]
      : process.platform === "win32" ||
          process.env.WSL_DISTRO_NAME ||
          process.env.WSL_INTEROP
        ? ["rundll32.exe", "url.dll,FileProtocolHandler"]
        : ["xdg-open"];
  const child = spawn(command, [...args, link], { stdio: "ignore" });
  child.on("error", (error) => console.error(error.message));
  child.unref();
}
const page = (name) =>
  readFileSync(new URL("../dist/" + name + ".html", import.meta.url), "utf8");
function project(e, entries) {
  const at = e.at;
  if (["refine_claim", "assess", "set_finding"].includes(e.action)) {
    const { at, ...finding } = e;
    return { type: "working", at, finding };
  }
  if (e.action === "write_report")
    return {
      type: "working",
      at,
      reportTarget: e.claim,
      targets: e.assessments.map((id) => entries.get(id).claim),
    };
  if (e.action === "set_thread")
    return {
      type: "working",
      at,
      threadChange: { thread: e.thread, state: e.state, reason: e.reason },
    };
  if (e.action === "advance")
    return { type: "skill", at, ...decisionSchema.parse(e) };
  if (e.action === "record_search")
    return {
      type: "web",
      at,
      text: e.query,
      search: true,
      action: { type: "search", result: e.result },
    };
  if (e.action === "link_citation")
    return { type: "working", at, citation: { from: e.from, to: e.to } };
  if (e.action === "record_passage") {
    let parent = entries.get(e.parent);
    while (parent && parent.action !== "record_passage")
      parent = entries.get(parent.parent);
    return {
      type: "web",
      at,
      text: e.url,
      search: false,
      action: {
        type: "passage",
        id: e.id,
        parent: parent?.id ?? null,
        url: e.url,
        locator: e.locator,
        quote: e.quote,
        version: e.version,
        retrievedAt: e.retrievedAt,
      },
    };
  }
}
const verdicts = {
  supported: "Supported",
  contradicted: "Refuted",
  mixed: "Conflicting Evidence/Cherrypicking",
  unresolved: "Not Enough Evidence",
};
export function finishedReport(state) {
  if (state.events.some((e) => e.action === "advance" && e.event === "finish"))
    return state.events.findLast((e) => e.action === "write_report");
}
function complete(state, events) {
  const entries = new Map(state.events.map((e) => [e.id, e]));
  const last = state.events.at(-1);
  const result = finishedReport(state);
  if (!result) return;
  const target = entries.get(result.claim);
  const report = {
    claim: target.action === "refine_claim" ? target.proposition : target.quote,
    summary: result.text,
    initialVerdict: null,
    verdict: verdicts[result.outcome],
    origin: null,
    facts: result.assessments.map((id) => {
      const a = entries.get(id);
      return {
        text: a.reason,
        relation: a.relation,
        status: "checked",
        challenge: null,
        citations: a.premises.map((key) => {
          const { url, quote } = entries.get(key);
          return { url, quote };
        }),
      };
    }),
  };
  const plan = { model: "unknown", strategy: "agent", evidence: "live-web" };
  if (target.action === "record_claim" && report.claim !== state.source)
    plan.submittedText = state.source;
  if (state.sourceUrl) plan.source = { kind: "url", url: state.sourceUrl };
  const at = last.at;
  const data = archive({
    plan,
    events: [
      target.action === "refine_claim"
        ? events[0]
        : { ...events[0], text: report.claim },
      ...events.slice(1),
      { type: "report", at },
    ],
    report,
    metrics: {
      status: "completed",
      toolCalls: events.filter((e) => e.type === "web").length,
      needsRevision: needsRevision(report),
    },
  });
  return { type: "report", at, archive: data };
}
function exportFiles(dir, id, data) {
  const folder = join(dir, "replays", id);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const html = join(folder, "index.html"),
    json = join(folder, "investigation.json");
  const body = "<body data-offline>";
  const payload = JSON.stringify(data);
  writeFileSync(json, payload, { mode: 0o600 });
  writeFileSync(
    html,
    page("replay").replace(
      body,
      () =>
        body +
        '<script type="application/json" id="recording">' +
        payload.replaceAll("<", "\\u003c") +
        "</script>",
    ),
    { mode: 0o600 },
  );
  return { html, json };
}
function initialEvents({ source, started: at }) {
  return [
    { type: "claim", at, text: source },
    { type: "start", at },
  ];
}
export function graphEvents(state) {
  const events = initialEvents(state),
    entries = new Map();
  for (const e of state.events) {
    entries.set(e.id, e);
    const step = project(e, entries);
    if (step) events.push(step);
  }
  const result = complete(state, events);
  if (result) events.push(result);
  return events;
}
export function graphs(dir, load) {
  const views = new Map();
  function update(id, state) {
    const view = views.get(id);
    if (!view || view.files) return;
    for (const e of state.events.slice(view.cursor)) {
      view.entries.set(e.id, e);
      const step = project(e, view.entries);
      if (step) {
        view.events.push(step);
        view.feed.publish(step);
      }
      view.cursor++;
    }
    const final = complete(state, view.events);
    if (final) {
      view.files = exportFiles(dir, id, final.archive);
      view.feed.publish(final);
    }
    return view.files;
  }
  async function open(id, mode, reopen = false) {
    let view = views.get(id);
    const start = !view;
    if (!view) {
      const stream = await feed(page("live"));
      if (views.has(id)) {
        stream.close();
        return open(id, mode);
      }
      const state = load(id);
      const events = initialEvents(state);
      view = { feed: stream, events, entries: new Map(), cursor: 0 };
      views.set(id, view);
      events.forEach(stream.publish);
    }
    update(id, load(id));
    if (mode === "browser" && (start || reopen)) openGraph(view.feed.url);
    return { session: id, url: view.feed.url, ...view.files };
  }
  return {
    open,
    update,
    connected: (id) => views.get(id)?.feed.connected() ?? false,
    close() {
      for (const v of views.values()) v.feed.close();
    },
  };
}
