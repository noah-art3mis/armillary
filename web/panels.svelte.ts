import type { InspectorProps } from "./inspector.ts";
import { hidePreview } from "../prototype/preview.ts";

export type Pin = {
  key: symbol;
  id: string;
  report: boolean;
  left: number;
  top: number;
  scroll: number;
  content: InspectorProps;
};

class Panels {
  pins = $state.raw<Pin[]>([]);
  reportOpen = $state(false);
  inReport = $state(false);
  #trigger?: HTMLButtonElement;

  openReference(trigger: HTMLButtonElement) {
    if (!this.inReport || !trigger.closest("#detail")) this.#trigger = trigger;
    this.inReport = true;
  }

  closeReference() {
    this.inReport = false;
    if (this.reportOpen) this.#trigger?.focus({ preventScroll: true });
    this.#trigger = undefined;
    hidePreview();
  }

  closeReport() {
    this.reportOpen = false;
    this.inReport = false;
    this.#trigger = undefined;
    this.pins = this.pins.filter((pin) => !pin.report);
  }

  pin(id: string, anchor: HTMLElement, content: InspectorProps) {
    const { left, top } = anchor.getBoundingClientRect();
    this.pins = [
      ...this.pins,
      {
        id,
        key: Symbol(),
        report: this.reportOpen,
        left,
        top,
        scroll: anchor.scrollTop,
        content,
      },
    ];
  }
  remove(key: symbol) {
    this.pins = this.pins.filter((pin) => pin.key !== key);
  }
}
export const panels = new Panels();
