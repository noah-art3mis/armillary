import type { ComponentProps } from "svelte";
import type { Topic } from "../prototype/methodology.ts";
import type MethodLinks from "../prototype/MethodLinks.svelte";

class MethodState {
  visible = $state(false);
  title = $state("");
  item = $state.raw<Topic>();
  links = $state.raw<ComponentProps<typeof MethodLinks>>();
  preview = $state.raw<Topic>();
  close!: () => void;
  showConnections!: () => void;
}
export const methodState = new MethodState();
