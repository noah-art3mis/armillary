import { displayTime } from "./time.js";
export function costRows({ events, cost, modelCost }, t = (key) => key) {
  let searches = 0,
    search = 0,
    reads = 0,
    images = 0,
    other = 0;
  for (const event of events) {
    const amount = event.cost ?? 0;
    if (event.type === "search") {
      searches++;
      search += amount;
    } else if (event.type === "source" && event.mime?.startsWith("image/"))
      images += amount;
    else if (
      event.type === "source" ||
      (event.type === "note" && event.actor === "reader")
    )
      reads += amount;
    else other += amount;
  }
  return [
    [
      "Model",
      modelCost ?? Math.max(0, (cost ?? 0) - search - reads - images - other),
    ],
    [t("Searches") + " (" + searches + ")", search],
    ["Source reads", reads],
    ...(images ? [["Images", images]] : []),
    ...(other ? [["Other", other]] : []),
  ];
}

export function showTooltip(trigger, panel) {
  if (trigger.hidden || !trigger.getClientRects().length) return;
  panel.showPopover();
  const box = trigger.getBoundingClientRect();
  const gap = parseFloat(getComputedStyle(panel).getPropertyValue("--space-2"));
  panel.style.left =
    Math.max(gap, Math.min(box.left, innerWidth - panel.offsetWidth - gap)) +
    "px";
  const below = box.bottom + gap,
    above = box.top - panel.offsetHeight - gap;
  const limit = innerHeight - panel.offsetHeight - gap;
  panel.style.top =
    Math.max(gap, below <= limit ? below : above >= gap ? above : limit) + "px";
}

export function costPopover(trigger, panel, money) {
  function hide() {
    panel.hidePopover();
  }
  function show() {
    showTooltip(trigger, panel);
  }
  trigger.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "touch") show();
  });
  trigger.addEventListener("focus", show);
  trigger.addEventListener("click", show);
  trigger.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch" && !panel.contains(event.relatedTarget))
      hide();
  });
  panel.addEventListener("pointerleave", hide);
  trigger.addEventListener("blur", hide);
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && panel.matches(":popover-open")) {
        e.stopImmediatePropagation();
        hide();
      }
    },
    true,
  );
  document.addEventListener("pointerdown", (e) => {
    if (!trigger.contains(e.target) && !panel.contains(e.target)) hide();
  });
  window.addEventListener("resize", hide);
  function render(data, provider, budget, t = (key) => key) {
    const config = document.createElement("dl"),
      charges = document.createElement("dl");
    function row(list, label, value) {
      const dt = document.createElement("dt"),
        dd = document.createElement("dd");
      dt.textContent = t(label);
      dd.textContent = value;
      list.append(dt, dd);
    }
    row(config, "Model", provider);
    if (data.provider === "openrouter") row(config, "Provider", "OpenRouter");
    if (data.searchProvider === "exa") row(config, "Search", "Exa");
    if (data.endPublishedDate)
      row(config, "Published before", displayTime(data.endPublishedDate));
    if (data.tokens != null)
      row(
        config,
        "Tokens",
        data.tokens.toLocaleString(document.documentElement.lang),
      );
    if (budget != null) row(config, "Budget", money(budget));
    for (const [label, value] of costRows(data, t))
      row(charges, label, money(value));
    row(charges, "Total", money(data.cost ?? 0));
    panel.replaceChildren(config, charges);
    for (const text of [
      data.uncertain && "Charge unconfirmed",
      data.provider === "chatgpt" && "Excludes ChatGPT plan usage",
    ]) {
      if (text) {
        const note = document.createElement("small");
        note.textContent = t(text);
        panel.append(note);
      }
    }
    if (panel.matches(":popover-open")) show();
  }
  return { render, hide };
}
