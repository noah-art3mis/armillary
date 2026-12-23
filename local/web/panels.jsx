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
import { eventTitle, label, number, frontier, openLead } from "./events.js";
const $ = (id) => document.getElementById(id);
const fold = (value) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

// Keep the journal and composer mounted across sheet changes. Their renderers
// own the live text, draft and selection, including while the sheet is closed.
function slot(element, follow = false, initiallyHidden = true) {
  let scroll;
  const home = element.parentNode;
  const next = element.nextSibling;
  return (target) => {
    if (!target) return;
    element.hidden = false;
    target.append(element);
    if (follow) element.scrollTop = scroll ?? element.scrollHeight;
    return () => {
      if (follow) scroll = element.scrollTop;
      element.hidden = initiallyHidden;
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
  "Source",
  "Passage",
];
function Investigation({
  state,
  t,
  inspect,
  open,
  conversation,
  reportAction,
  cards,
  selected,
}) {
  const [tab, setTab] = useState("log"),
    [query, setQuery] = useState(""),
    [order, setOrder] = useState("type"),
    [collapsed, setCollapsed] = useState(new Set());
  const cursor = useRef(-1);
  const term = fold(query);
  const nodes = tab === "nodes";
  const transcript = !nodes && !term;
  const leads = nodes && order === "leads";
  const groups = leads ? frontier(state.events) : [];
  const leadIds = new Set(
    groups.flatMap((group) => group.items.map((e) => e.id)),
  );
  let total = 0;
  const results =
    transcript || !open
      ? []
      : state.events.flatMap((event, i) => {
          if (nodes && !(leads ? leadIds.has(event.id) : cards[event.id]))
            return [];
          total++;
          const title = eventTitle(event, t),
            kind = t(label(event)),
            code = "#" + number(i + 1);
          const fields = [
            title,
            kind,
            event.id,
            code,
            event.detail,
            event.quote,
            event.url,
            event.query,
            ...(event.results || []).flatMap((r) => [r.title, r.url]),
          ];
          return !term || fold(fields.join(" ")).includes(term)
            ? [{ event, title, kind, code }]
            : [];
        });
  const grouped = nodes && order !== "path";
  const matches = new Map(results.map((item) => [item.event.id, item]));
  const byType = Map.groupBy(results, (item) => label(item.event));
  const sections = leads
    ? groups.map(({ title, items }) => [
        title,
        items.map((e) => matches.get(e.id)).filter(Boolean),
      ])
    : [...new Set([...typeOrder, ...byType.keys()])].map((type) => [
        type,
        byType.get(type) || [],
      ]);
  const visibleSections = sections.filter(([, items]) => items.length);
  const ordered = grouped
    ? visibleSections.flatMap(([, items]) => items)
    : results;
  function choose(item) {
    cursor.current = ordered.indexOf(item);
    inspect(item.event.id);
  }
  function card(item) {
    const { event, title, kind, code } = item;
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
            <div ref={reportAction} />
          </div>
          {nodes && (
            <div className="node-order">
              {Object.entries({
                type: t("By type"),
                path: t("In order"),
                leads:
                  t("Leads") +
                  " (" +
                  state.events.filter(openLead).length +
                  ")",
              }).map(([key, name]) => (
                <button
                  type="button"
                  key={key}
                  id={key === "leads" ? "open-leads" : "order-" + key}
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
                    : t(
                        leads && !term ? "No outstanding leads." : "No matches",
                      )}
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
                          <strong>{t(name)}</strong>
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
  let conversation = slot(log, true);
  const root = createRoot(host);
  let state, t, cards, selected;
  const reportAction = slot($("open-report"), false, false);
  function draw() {
    if (!state) return;
    flushSync(() =>
      root.render(
        <Investigation
          key={state.id}
          state={state}
          cards={cards}
          selected={selected}
          reportAction={reportAction}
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
    update(data, translate, index, selection) {
      cards = index;
      selected = selection;
      if (data.id !== state?.id) conversation = slot(log, true);
      state = data;
      t = translate;
      draw();
    },
  };
}

export function reportDialog(report) {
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
}
