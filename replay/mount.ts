import { mount } from "svelte";
import Replay from "./Replay.svelte";
import type { Logo } from "../prototype/chrome.ts";
import type { Archive } from "./archive.ts";

export function showReplay(initial?: Archive, logo?: Logo) {
  return mount(Replay, { target: document.body, props: { initial, logo } });
}
