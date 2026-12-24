import { element as $ } from "./elements.ts";
import { caseUrl, type transport } from "./transport.ts";
import { workspace } from "./workspace.svelte.ts";
import { flushSync } from "svelte";
import type { Action } from "../application/session.ts";
import type { Workbench, Selection, Sheet, View } from "./workbench.ts";
import type { Translate } from "./panel-search.ts";
export function composer({
  view,
  select,
  t,
  compact,
  sheet,

  api,
  revision,
  error,
  operation,
  render,
}: {
  view: Workbench;
  select(id: Selection): void;
  t: Translate;
  compact: MediaQueryList;
  sheet: () => Sheet;

  api: ReturnType<typeof transport>["api"];
  revision(): number;
  error(message: string): void;
  operation(
    control: HTMLButtonElement,
    task: () => Promise<void>,
  ): Promise<void>;
  render(data: View): void;
}) {
  const { current: active, numberFor } = view;
  function reset() {
    workspace.target = undefined;
    workspace.message = "";
  }
  function prepareCorrection(id: string, text: string) {
    if (
      !workspace.actions?.compose ||
      (workspace.message && !confirm(t("Replace your current draft?")))
    )
      return;
    workspace.message = "#" + numberFor(id) + " " + text;
    workspace.target = id;
    if (compact.matches) select(null);
    if (!workspace.notesOpen) workspace.showNotes(true);
    sheet().showLog();
    flushSync();
    $("message").focus();
  }
  function send(control: HTMLButtonElement, payload: Action) {
    if (active().readOnly) return;
    const n = revision();
    return operation(control, async () => {
      const response = await api(caseUrl(active().id), payload);
      if (n !== revision()) return;
      if (payload.text && workspace.message.trim() === payload.text) {
        reset();
      }
      if (response.revision! >= (active().revision ?? 0)) render(response);
    });
  }
  return { reset, prepareCorrection, send };
}
