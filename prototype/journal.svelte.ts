import { flushSync } from "svelte";
import { MediaQuery } from "svelte/reactivity";
import { installDrawers } from "./drawers.ts";
class Journal {
  open = $state(false);
  tab = $state<"log" | "nodes">("log");
  readonly members = new WeakMap<HTMLElement, string[]>();
  readonly compact = new MediaQuery("(max-width: 959px)");
  get covered() {
    return this.compact.current && this.open;
  }
  private controls!: ReturnType<typeof installDrawers>;
  install() {
    this.controls = installDrawers(this);
    return this.controls;
  }
  setOpen(open: boolean) {
    flushSync(() => {
      this.open = open;
      if (!open) this.tab = "log";
    });
  }
  toggle = () => this.controls.show(!this.open);
  close = () => this.controls.dismiss();
}
export { Journal };
