import { element as $ } from "./elements.ts";
import { caseUrl, type transport } from "./transport.ts";
import { eventTitle, references } from "./events.js";
import type { Action } from "../application/session.ts";
import type { Workbench, Selection, Sheet, View } from "./workbench.ts";
import type { Translate } from "./panel-search.ts";
export function composer({
  view,
  select,
  t,
  compact,
  sheet,
  allowMotion,
  detail,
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
  sheet: Sheet;
  allowMotion: MediaQueryList;
  detail(): void;
  api: ReturnType<typeof transport>["api"];
  revision(): number;
  error(message: string): void;
  operation(
    control: HTMLButtonElement,
    task: () => Promise<void>,
  ): Promise<void>;
  render(data: View): void;
}) {
  const { current: active, byId, numberFor } = view;
  const message = $<HTMLTextAreaElement>("message");
  let target: Selection;
  function reset() {
    target = undefined;
    message.value = "";
    sizeMessage();
  }
  function prepareCorrection(id: string, text: string) {
    if (
      $("compose").hidden ||
      (message.value && !confirm(t("Replace your current draft?")))
    )
      return;
    message.value = "#" + numberFor(id) + " " + text;
    target = id;
    if (compact.matches) select(null);
    if ($("notes").hidden) $("notes-toggle").click();
    syncTarget();
    sheet.showLog();
    sizeMessage();
    message.focus();
  }
  function syncTarget() {
    const current = active();
    let ids: string[];
    try {
      ids = references(current.events, message.value);
    } catch {
      ids = [];
    }
    const pinned = byId(
      ids[0] ?? (target === undefined ? view.selection() : target),
    );
    $("target-row").hidden = !pinned;
    $("clear").hidden = ids.length > 0;
    $("target").textContent = pinned
      ? ids.length > 1
        ? ids.map((id) => "#" + numberFor(id)).join(" · ")
        : "#" + numberFor(pinned.id) + " · " + eventTitle(pinned, t)
      : "";
  }
  $("clear").onclick = () => {
    target = message.value ? null : undefined;
    select(null);
  };
  let messageResize: Animation | undefined;
  function sizeMessage() {
    const start = message.offsetHeight;
    messageResize?.cancel();
    message.style.height = "auto";
    if (message.value && message.clientWidth)
      message.style.height = message.scrollHeight + "px";
    const end = message.offsetHeight;
    if (start && end && start !== end && allowMotion.matches) {
      messageResize = message.animate(
        { height: [start + "px", end + "px"] },
        { duration: 160, easing: "ease-out" },
      );
    }
  }
  let messageWidth: number | undefined;
  new ResizeObserver(([entry]) => {
    const width = entry.contentRect.width;
    if (width === messageWidth) return;
    messageWidth = width;
    sizeMessage();
  }).observe(message);
  message.oninput = () => {
    sizeMessage();
    if (!message.value) {
      target = undefined;
      detail();
    } else if (target === undefined) target = view.selection() ?? null;
    syncTarget();
  };
  function send(control: HTMLButtonElement, payload: Action) {
    if (active().readOnly) return;
    const n = revision();
    return operation(control, async () => {
      const response = await api(caseUrl(active().id), payload);
      if (n !== revision()) return;
      if (payload.text && message.value.trim() === payload.text) {
        reset();
      }
      if (response.revision! >= (active().revision ?? 0)) render(response);
    });
  }
  $("compose").onsubmit = (e) => {
    e.preventDefault();
    const text = message.value.trim();
    if (!text) return;
    let ids: string[];
    try {
      ids = references(active().events, text);
    } catch (e) {
      error(e instanceof Error ? e.message : String(e));
      return;
    }
    send($<HTMLButtonElement>("send"), {
      action: "message",
      text,
      target:
        ids[0] ??
        (target === undefined ? view.selection() : target) ??
        undefined,
    });
  };

  return { reset, syncTarget, prepareCorrection, send };
}
