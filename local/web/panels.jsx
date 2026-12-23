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
const $ = (id) => document.getElementById(id);
const fold = (value) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

// Keep the journal and composer mounted across sheet changes. Their renderers
// own the live text, draft and selection, including while the sheet is closed.
function slot(element, follow = false) {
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
      element.hidden = true;
      home.insertBefore(element, next?.parentNode === home ? next : null);
    };
  };
}

function Investigation({ state, t, inspect, open, conversation }) {
  const [tab, setTab] = useState("log"),
    [query, setQuery] = useState("");
  const cursor = useRef(-1);
  const term = fold(query);
  const transcript = tab === "log" && !term;
  let total = 0;
  const results =
    transcript || !open
      ? []
      : state.events.flatMap((event, i) => {
          if (tab !== "log" && event.type !== tab) return [];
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
          return fold(fields.join(" ")).includes(term)
            ? [{ event, title, kind, code }]
            : [];
        });
  function choose(i) {
    cursor.current = i;
    inspect(results[i].event.id);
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
              source: "Sources",
              finding: "Findings",
            }).map(([key, name]) => (
              <TabsTrigger key={key} value={key}>
                {t(name)}
              </TabsTrigger>
            ))}
          </TabsList>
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
                choose((cursor.current + 1) % results.length);
                if (!$("notes").hidden) e.currentTarget.focus();
              }
            }}
          />
          {transcript && <TabsContent value="log" ref={conversation} />}
          {!transcript && (
            <TabsContent key={tab + term} value={tab} className="case-results">
              <output>
                {results.length
                  ? results.length + " / " + total
                  : t("No matches")}
              </output>
              {results.map(({ event, title, kind, code }, i) => (
                <button
                  key={event.id}
                  type="button"
                  className="chip case-match"
                  data-node={event.id}
                  onClick={() => choose(i)}
                >
                  <small>
                    {code} · {kind}
                  </small>
                  <strong>{title}</strong>
                  <span>{event.quote || event.detail || event.url}</span>
                </button>
              ))}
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
  let state, t;
  function draw() {
    if (!state) return;
    flushSync(() =>
      root.render(
        <Investigation
          key={state.id}
          state={state}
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
    update(data, translate) {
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
