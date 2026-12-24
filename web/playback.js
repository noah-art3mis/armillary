import { createReplay } from "./replay.js";
import { $ } from "./dom.js";
import { icon } from "./icons.js";

export function installPlayback({ current, t, show, render }) {
  const replay = createReplay({
    speed: () => Number($("speed").value),
    changed: playbackLabel,
    show(frame) {
      $("position").max = replay.length - 1;
      $("position").value = replay.step;
      show(frame);
    },
  });
  $("end").innerHTML = icon("end");
  function playbackLabel() {
    const play = $("play");
    play.title = replay.playing
      ? t("Pause")
      : replay.source
        ? t("Play")
        : t("Replay");
    play.setAttribute("aria-label", play.title);
    if (replay.source) play.innerHTML = icon(replay.playing ? "pause" : "play");
    else play.textContent = play.title;
  }
  $("speed").onchange = replay.reschedule;
  $("position").oninput = () => replay.seek(Number($("position").value));
  $("replay").onclick = $("play").onclick = () => {
    $("menu").hidePopover();
    replay.toggle(current());
  };
  $("end").onclick = () => render(replay.exit());
  return { replay, playbackLabel };
}
