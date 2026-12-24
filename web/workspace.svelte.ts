import { SvelteSet } from "svelte/reactivity";
import type { InspectorProps, createInspector } from "./inspector.ts";
import type { destination } from "./navigation.ts";
import type { LogOptions } from "./journal-view.ts";
import type { Comparison } from "./reference.ts";
import type { costSummary } from "./costs.ts";
const logKey = "armillary.logView";
function logStyle() {
  try {
    if (localStorage.getItem(logKey) === "timeline") return "timeline";
  } catch {}
  return "list";
}
import { number } from "./events.ts";
import {
  Playback,
  caseActions,
  type Investigation,
  type ReplayFrame,
} from "./workspace.ts";
import { outcome } from "./report-content.ts";
import { assessment } from "../projections/assessment.ts";
import { failureText } from "./transport.ts";

type View = Investigation | ReplayFrame;
type Translate = (label: string) => string;

export const money = (n: number) =>
  Number(n).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 6,
  });

const preferenceKey = "armillary.language";
function languagePreference() {
  try {
    const value = localStorage.getItem(preferenceKey);
    if (value && ["en", "pt-BR", "es"].includes(value)) return value;
  } catch {}
  return "auto";
}
class Workspace {
  pending = new SvelteSet<HTMLButtonElement>();
  route = $state<ReturnType<typeof destination>>("home");
  back = $state("#start");
  returning = $state(false);
  mountGraph!: () => () => void;
  notesOpen = $state(false);
  showNotes!: (open: boolean) => void;
  closeNotes!: () => void;
  detail = $state.raw<InspectorProps>();
  preview = $state.raw<InspectorProps>();
  relations =
    $state.raw<ReturnType<ReturnType<typeof createInspector>["relations"]>>();
  describe = $state.raw<ReturnType<typeof createInspector>["describe"]>();
  dismiss!: () => void;
  navigate!: () => void;
  disconnect!: () => void;
  escape!: (event: KeyboardEvent) => void;
  preference = $state(languagePreference());
  onLanguage!: () => void;
  changeLanguage(value: string) {
    this.preference = value;
    try {
      localStorage.setItem(preferenceKey, value);
    } catch {}
    this.onLanguage();
  }

  locale = $state("en");
  logStyle = $state(logStyle());
  setLogStyle(value: string) {
    this.logStyle = value;
    try {
      localStorage.setItem(logKey, value);
    } catch {}
  }
  onRun!: (control: HTMLButtonElement) => void;
  message = $state("");
  target = $state<string | null>();
  send!: (
    control: HTMLButtonElement,
    payload: import("../application/session.ts").Action,
  ) => void;
  clearSelection!: () => void;
  journal = $state.raw<LogOptions>();
  comparison = $state.raw<Comparison>();
  billing = $state.raw<ReturnType<typeof costSummary>>();

  error = $state("");
  browse = $state({ open: false, query: "", category: "All" });
  selected = $state<string | null>();
  budget = $state<number | null>();
  spending = $derived.by(() => {
    if (!this.view) return "";
    return (
      money(this.view.cost ?? 0) +
      (this.budget != null ? " / " + money(this.budget) : "") +
      (this.view.uncertain ? " · " + this.t("charge unconfirmed") : "")
    );
  });
  snapshot = $state.raw<ReturnType<typeof assessment>>();
  view = $state.raw<View>();
  t = $state.raw<Translate>((key) => key);
  playback = $state.raw<Playback>();
  step = $state(0);
  speed = $state(1);
  lost = $state(false);
  #timer = $state<number>();
  playing = $derived(this.#timer !== undefined);
  actions = $derived(this.view && caseActions(this.view));
  interruption = $derived(
    this.view?.status === "failed" &&
      (this.view.failure
        ? failureText(this.view.failure, this.t)
        : this.view.error),
  );
  verdict = $derived(
    this.view?.status === "done" ? outcome(this.view, this.snapshot) : "",
  );
  label = $derived.by(() => {
    if (!this.view) return "";
    if (this.playback)
      return (
        this.t("Replay") + " " + (this.step + 1) + " / " + this.playback.length
      );
    return this.t(
      this.interruption || this.verdict || outcome(this.view, this.snapshot),
    );
  });

  // The graph and journal consume the same snapshot as the toolbar.
  numbers = $derived(
    new Map(this.view?.events.map((e, i) => [e.id, number(i + 1)])),
  );
  onInspect!: (id: string) => void;
  onFrame!: (frame: View) => void;

  show(view: View, t: Translate) {
    const snapshot = assessment(view.events);
    if (view.status === "replaying") this.selected = undefined;
    else if (this.selected && this.snapshot?.verdict?.id === this.selected)
      this.selected = snapshot.verdict?.id;
    if (
      view !== this.view &&
      !this.playback &&
      this.view?.status !== "replaying"
    )
      this.budget = view.budget;
    this.snapshot = snapshot;
    this.view = view;
    this.t = t;
    this.lost = false;
    return snapshot;
  }

  clear() {
    this.pause();
    this.browse.open = false;
    this.playback = undefined;
    this.selected = this.budget = undefined;
    this.error = "";
    this.detail = this.preview = this.relations = undefined;
    this.journal = undefined;
    this.billing = undefined;
    this.comparison = undefined;
    this.snapshot = undefined;
    this.view = undefined;
  }

  pause() {
    window.clearInterval(this.#timer);
    this.#timer = undefined;
  }

  #play() {
    this.pause();
    this.#timer = window.setInterval(
      () => this.#showStep(this.step + 1),
      850 / this.speed,
    );
  }

  setSpeed(speed: number) {
    this.speed = speed;
    if (this.playing) this.#play();
  }

  #showStep(index: number) {
    if (!this.playback) return;
    this.step = index;
    this.onFrame(this.playback.frame(index));
    if (index === this.playback.length - 1) this.pause();
  }

  seek(index: number) {
    this.pause();
    this.#showStep(index);
  }

  toggle() {
    if (this.playing) return this.pause();
    if (!this.playback) {
      if (!this.view || this.view.status === "replaying") return;
      this.playback = new Playback(this.view);
      this.#showStep(0);
    } else if (this.step === this.playback.length - 1) this.#showStep(0);
    if (this.step < this.playback.length - 1) this.#play();
  }

  end() {
    if (!this.playback) return;
    const { original } = this.playback;
    this.pause();
    this.playback = undefined;
    this.onFrame(original);
  }
}

export const workspace = new Workspace();
