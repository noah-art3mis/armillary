import { hidePreview } from "../prototype/preview.js";
import React, { useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import {
  Dialog,
  DialogContent,
  Sheet,
  SheetContent,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "./ui.jsx";
import { eventTitle, label, number } from "./events.js";
import { icon } from "./icons.js";
const $ = (id) => document.getElementById(id);
const fold = (value) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

// Keep the journal and composer mounted across sheet changes. Their renderers
// own the live text, draft and selection, including while the sheet is closed.
function slot(element) {
  const home = element.parentNode;
  const next = element.nextSibling;
  return (target) => {
    if (!target) return;
    element.hidden = false;
    target.append(element);
    return () => {
      element.hidden = true;
      home.insertBefore(element, next?.parentNode === home ? next : null);
    };
  };
}

const typeOrder = [
  "Verdict",
  "Claim",
  "Question",
  "Finding",
  "Context",
  "Open question",
  "Assertion",
  "Source",
  "Observation",
  "Passage",
  "Leads",
];
function Investigation({
  state,
  t,
  inspect,
  open,
  conversation,
  logControl,
  cards,
  selected,
}) {
  const [tab, setTab] = useState("log"),
    [query, setQuery] = useState(""),
    [order, setOrder] = useState("type"),
    [collapsed, setCollapsed] = useState(new Set());
  const cursor = useRef(-1);
  React.useImperativeHandle(
    logControl,
    () => () => {
      setTab("log");
      setQuery("");
      cursor.current = -1;
    },
    [],
  );
  const term = fold(query);
  const nodes = tab === "nodes";
  const transcript = !nodes && !term;
  let total = 0;
  const results =
    transcript || !open
      ? []
      : state.events.flatMap((event, i) => {
          if (nodes && !cards[event.id] && event.type !== "observation")
            return [];
          total++;
          const title = eventTitle(event, t),
            kind =
              nodes && cards[event.id]
                ? cards[event.id].groupName
                : t(label(event)),
            code = "#" + number(i + 1);
          const fields = [
            title,
            kind,
            cards[event.id]?.indexStatus,
            event.id,
            code,
            event.detail,
            event.quote,
            ...Object.values(event.roles ?? {}),
            event.url,
            event.query,
            ...(event.results || []).flatMap((r) => [r.title, r.url]),
          ];
          return !term || fold(fields.join(" ")).includes(term)
            ? [{ event, title, kind, code }]
            : [];
        });
  const grouped = nodes && order === "type";
  const byType = Map.groupBy(results, (item) => item.kind);
  const visibleSections = [...new Set([...typeOrder.map(t), ...byType.keys()])]
    .filter((type) => byType.has(type))
    .map((type) => [type, byType.get(type)]);
  const ordered = grouped
    ? visibleSections.flatMap(([, items]) => items)
    : results;
  function choose(item) {
    cursor.current = ordered.indexOf(item);
    inspect(item.event.id);
  }
  function card(item) {
    const { event, title, kind, code } = item;
    const status = nodes && cards[event.id]?.indexStatus;
    const detail = event.quote || event.detail || event.url;
    return (
      <button
        key={event.id}
        type="button"
        className="chip case-match"
        data-node={event.id}
        aria-pressed={selected === event.id}
        onClick={() => choose(item)}
      >
        <small>
          {code} · {kind}
          {status && " · " + status}
        </small>
        <strong>{title}</strong>
        {detail && detail !== title && <span>{detail}</span>}
      </button>
    );
  }
  return (
    <Sheet
      open={open}
      modal={false}
      onOpenChange={(value) => {
        if (!value) $("notes-close").click();
      }}
    >
      <SheetContent
        aria-labelledby="notes-title"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => {
          if (!$("notes").contains(document.activeElement)) e.preventDefault();
          else e.stopPropagation();
        }}
      >
        <Tabs
          value={tab}
          onValueChange={(key) => {
            setTab(key);
            cursor.current = -1;
          }}
        >
          <TabsList aria-label={t("Investigation log")}>
            {Object.entries({
              log: "Log",
              nodes: "Nodes",
            }).map(([key, name]) => (
              <TabsTrigger key={key} value={key}>
                {t(name)}
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="case-search">
            <label>
              <span dangerouslySetInnerHTML={{ __html: icon("search") }} />
              <input
                type="search"
                aria-label={t("Search this case")}
                placeholder={t("Search this case")}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  cursor.current = -1;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && term && results.length) {
                    e.preventDefault();
                    choose(ordered[(cursor.current + 1) % ordered.length]);
                    if (!$("notes").hidden) e.currentTarget.focus();
                  }
                }}
              />
            </label>
          </div>
          {nodes && (
            <div className="node-order">
              {Object.entries({
                type: t("By type"),
                path: t("In order"),
              }).map(([key, name]) => (
                <button
                  type="button"
                  key={key}
                  id={"order-" + key}
                  aria-pressed={order === key}
                  onClick={() => {
                    setOrder(key);
                    cursor.current = -1;
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          {transcript && <TabsContent value="log" ref={conversation} />}
          {!transcript && (
            <TabsContent
              key={tab + order + term}
              value={tab}
              className="case-results"
            >
              {(term || !results.length) && (
                <output>
                  {results.length
                    ? results.length + " / " + total
                    : t("No matches")}
                </output>
              )}
              {grouped
                ? visibleSections.map(([name, items]) => {
                    const key = order + name;
                    return (
                      <details key={key} open={!!term || !collapsed.has(key)}>
                        <summary
                          data-kind={name}
                          onClick={(e) => {
                            if (term) return;
                            e.preventDefault();
                            const next = new Set(collapsed);
                            if (next.has(key)) next.delete(key);
                            else next.add(key);
                            setCollapsed(next);
                          }}
                        >
                          <strong>{name}</strong>
                          <span>{items.length}</span>
                        </summary>
                        {items.map(card)}
                      </details>
                    );
                  })
                : results.map(card)}
            </TabsContent>
          )}
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
export function investigationSheet(inspect) {
  const log = $("conversation");
  const host = document.createElement("div");
  host.className = "investigation-sheet";
  log.before(host);
  const conversation = slot(log);
  const root = createRoot(host);
  const logControl = React.createRef();
  let state, t, cards, selected;
  function draw() {
    if (!state) return;
    flushSync(() =>
      root.render(
        <Investigation
          key={state.id}
          state={state}
          cards={cards}
          selected={selected}
          logControl={logControl}
          t={t}
          conversation={conversation}
          open={!$("notes").hidden}
          inspect={inspect}
        />,
      ),
    );
  }
  return {
    draw,
    showLog() {
      flushSync(() => logControl.current());
    },
    update(data, translate, index, selection) {
      cards = index;
      selected = selection;
      state = data;
      t = translate;
      draw();
    },
  };
}

export function reportDialog(report, { select, clearPins, copyText, t }) {
  // Native dialogs and the menu above the sheet own Escape, including the source reader.
  window.addEventListener(
    "keydown",
    (event) => {
      if (
        event.key === "Escape" &&
        document.querySelector("dialog:modal:not(#report),#menu:popover-open")
      )
        event.stopPropagation();
    },
    true,
  );
  const panel = $("detail"),
    panelHome = panel.parentNode;
  let returnChip;
  function closeReference() {
    if (!report.contains(panel)) return;
    panel.removeAttribute("popover");
    panelHome.append(panel);
    select(null);
    if (report.open) returnChip?.focus({ preventScroll: true });
    hidePreview();
    returnChip = undefined;
  }
  report.addEventListener("close", () => {
    hidePreview();
    clearPins(report);
    closeReference();
  });
  report.addEventListener("cancel", (event) => {
    if (!report.contains(panel)) return;
    event.preventDefault();
    closeReference();
  });
  $("copy-report").onclick = async () => {
    try {
      await navigator.clipboard.writeText(copyText());
      $("copy-status").textContent = t("Copied");
    } catch {
      $("copy-status").textContent = t(
        "Copy failed. Select the report text to copy it manually.",
      );
    }
  };

  function openReference(b) {
    if (report.contains(b)) returnChip = b;

    if (!report.contains(panel)) {
      panel.popover = "manual";
      report.append(panel);
    }
    panel.hidden = false;
    if (!panel.matches(":popover-open")) panel.showPopover();
  }

  const body = report.querySelector(".report-sheet");
  const host = document.createElement("div");
  report.append(host);
  const content = slot(body);
  const root = createRoot(host);
  function draw(open) {
    flushSync(() =>
      root.render(
        <Dialog
          open={open}
          modal={false}
          onOpenChange={(next) => {
            if (!next) report.close();
          }}
        >
          <DialogContent
            aria-labelledby="report-title"
            ref={content}
            onEscapeKeyDown={(e) => {
              e.stopPropagation();
              if ($("citation-preview").matches(":popover-open")) {
                e.preventDefault();
                $("citation-preview").hidePopover();
                return;
              }
              if (report.querySelector("#detail")) {
                e.preventDefault();
                report.dispatchEvent(new Event("cancel", { cancelable: true }));
              }
            }}
            onInteractOutside={(e) => {
              if (e.target !== report) e.preventDefault();
            }}
          />
        </Dialog>,
      ),
    );
  }
  $("open-report").onclick = () => {
    $("copy-status").textContent = "";
    $("menu").hidePopover();
    draw(true);
    report.showModal();
    body.scrollTop = 0;
  };
  $("dismiss-report").onclick = $("close-report").onclick = () =>
    report.close();
  report.addEventListener("close", () => draw(false));
  return { openReference, closeReference };
}
