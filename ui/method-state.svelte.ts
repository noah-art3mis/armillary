import { GraphControls } from "./graph-state.svelte.ts";
import type { ComponentProps } from "svelte";
import type { Topic } from "../prototype/methodology.ts";
import type MethodLinks from "../prototype/MethodLinks.svelte";

class MethodState {
  controls = new GraphControls();
  visible = $state(false);
  active = $state<string>();
  selected = $state<string>();
  item = $state.raw<Topic>();
  links = $state.raw<ComponentProps<typeof MethodLinks>>();
  preview = $state.raw<Topic>();
}
export const methodState = new MethodState();
