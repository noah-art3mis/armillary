import { mount, flushSync } from "svelte";
import Live from "../web/Live.svelte";
export const live = flushSync(() => mount(Live, { target: document.body }));
