import { mount } from "svelte";
import Standalone from "../prototype/Standalone.svelte";
export const standalone = mount(Standalone, { target: document.body });
