import { $ } from "./dom.js";
import { caseUrl } from "./transport.js";
import { eventTitle, references } from "./events.js";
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
}) {
  const { current, selection, byId, numberFor } = view;
  function reset() {
    target = undefined;
    message.value = "";
    sizeMessage();
  }
  const message = $("message");
  let target;
  function prepareCorrection(id, text) {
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
    let ids;
    try {
      ids = references(current().events, message.value);
    } catch {
      ids = [];
    }
    const pinned = byId(
      ids[0] ?? (target === undefined ? selection() : target),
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
  let messageResize;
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
  let messageWidth;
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
    } else if (target === undefined) target = selection() ?? null;
    syncTarget();
  };
  function send(control, payload) {
    if (current().readOnly) return;
    const n = revision();
    return operation(control, async () => {
      const response = await api(caseUrl(current().id), payload);
      if (n !== revision()) return;
      if (payload.text && message.value.trim() === payload.text) {
        reset();
      }
      if (response.revision >= current().revision) render(response);
    });
  }
  $("compose").onsubmit = (e) => {
    e.preventDefault();
    const text = message.value.trim();
    if (!text) return;
    let ids;
    try {
      ids = references(current().events, text);
    } catch (e) {
      error(e.message);
      return;
    }
    send($("send"), {
      action: "message",
      text,
      target:
        ids[0] ?? (target === undefined ? selection() : target) ?? undefined,
    });
  };
  return { reset, syncTarget, prepareCorrection, send };
}
