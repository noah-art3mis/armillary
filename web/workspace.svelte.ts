import {
  Playback,
  caseActions,
  type Investigation,
  type ReplayFrame,
} from "./workspace.ts";
import { outcome } from "./report-content.ts";
import type { assessment } from "../projections/assessment.ts";
import { failureText } from "./transport.ts";

type View = Investigation | ReplayFrame;
type Translate = (label: string) => string;

class Workspace {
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
  onFrame!: (frame: View) => void;

  show(view: View, t: Translate, snapshot: ReturnType<typeof assessment>) {
    this.snapshot = snapshot;
    this.view = view;
    this.t = t;
    this.lost = false;
  }

  clear() {
    this.pause();
    this.playback = undefined;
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
    this.clear();
    this.onFrame(original);
  }
}

export const workspace = new Workspace();
