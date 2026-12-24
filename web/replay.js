import { replayStops } from "./events.js";

// The full snapshot lives here for the entire replay. Views receive read-only
// prefixes, so restarting never turns the currently displayed frame into a case.
export function createReplay({ speed, show, changed }) {
  let state = { phase: "idle" },
    timer;
  function reschedule() {
    clearInterval(timer);
    if (state.phase === "playing")
      timer = setInterval(
        () => frame(state.step + 1, "playing"),
        850 / speed(),
      );
  }
  function transition(next) {
    const previous = state.phase;
    state = next;
    if (state.phase !== previous) {
      reschedule();
      changed();
    }
  }
  function frame(step, phase) {
    const { source, stops } = state;
    if (step === stops.length - 1) phase = "finished";
    transition({ source, stops, step, phase });
    show({
      ...source,
      readOnly: true,
      status: "replaying",
      events: source.events.slice(0, stops[step]),
    });
  }
  function pause() {
    if (state.phase !== "playing") return;
    transition({ ...state, phase: "paused" });
  }
  return {
    get phase() {
      return state.phase;
    },
    get playing() {
      return state.phase === "playing";
    },
    get source() {
      return state.source;
    },
    get step() {
      return state.step;
    },
    get length() {
      return state.stops?.length;
    },
    pause,
    reschedule,
    toggle(current) {
      switch (state.phase) {
        case "playing":
          return pause();
        case "paused":
          return transition({ ...state, phase: "playing" });
        case "idle":
          state = {
            phase: "idle",
            source: current,
            stops: replayStops(current.events),
          };
          break;
        case "finished":
          break;
      }
      frame(0, "playing");
    },
    seek(step) {
      frame(step, "paused");
    },
    exit() {
      const { source } = state;
      transition({ phase: "idle" });
      return source;
    },
  };
}
