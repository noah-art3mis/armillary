<script lang="ts">
  import { flushSync, onMount, untrack } from "svelte";
  import Header from "../ui/Header.svelte";
  import GraphWorkspace from "../ui/GraphWorkspace.svelte";
  import Methodology from "../ui/Methodology.svelte";
  import Overlays from "../ui/Overlays.svelte";
  import Report from "../ui/Report.svelte";
  import { mountMethodology } from "../prototype/methodology.ts";
  import type { Logo } from "../prototype/chrome.ts";
  import {
    workbenchControls,
    workspaceDetail,
  } from "../ui/graph-state.svelte.ts";
  import { graph, type Camera } from "../prototype/graph.ts";
  import Journal from "../prototype/Journal.svelte";
  import { Journal as JournalState } from "../prototype/journal.svelte.ts";
  const notes = new JournalState();
  import { reader } from "../prototype/reader.ts";
  import { icon } from "../web/icons.ts";
  import { loadArchive, timeline, type Archive } from "./archive.ts";
  import { ArchiveImports } from "./imports.svelte.ts";
  import { readLink } from "./share.ts";
  import { playTimeline } from "./playback.ts";
  import { replayView, type ReplayView } from "./view.ts";
  import ReplayImport from "./ReplayImport.svelte";
  import ReplayInspector from "./ReplayInspector.svelte";
  import ReplayLog from "./ReplayLog.svelte";
  import ReplayReport from "./ReplayReport.svelte";
  import ReplayShare from "./ReplayShare.svelte";

  let { initial, logo }: { initial?: Archive; logo?: Logo } = $props();

  let archive = $state.raw<Archive | null>(null);
  const events = $derived(archive ? timeline(archive) : []);
  let route = $state<"investigation" | "methodology">("investigation");
  let cursor = $state(0);
  let held = $state(false);
  let playing = $state(false);
  let selected = $state<string | null>(null);
  let hover = $state<{ id: string; above: boolean } | null>(null);
  let expanded = $state(false);
  let activeLink = $state<string>();
  let copyStatus = $state("");
  let archivedInspector = $state.raw<ReplayView | null>(null);

  const view = $derived(archive ? replayView(archive, events, cursor) : null);
  const locale = $derived(view?.locale ?? reader(undefined, undefined));
  const t = $derived(locale.t);
  const inspection = $derived(
    route === "methodology" ? archivedInspector : view,
  );
  const inspected = $derived(selected ?? hover?.id);
  const inspectionVisible = $derived(
    !!(inspected && inspection?.records[inspected]),
  );
  const hasEnd = $derived(held || cursor < events.length - 1);
  const verdict = $derived(view?.result?.verdict);
  const reportContent = $derived(
    view?.result
      ? { report: view.result, archive: view.archive, records: view.records, t }
      : null,
  );

  const query = <T extends HTMLElement = HTMLElement>(selector: string) =>
    document.querySelector<T>(selector)!;
  const compact = matchMedia("(max-width: 959px)");
  let map: HTMLElement;
  let panel: HTMLElement;
  let panelHome: HTMLElement;
  let conversation: HTMLElement;
  let menu: HTMLElement;
  let report: HTMLDialogElement;
  let share: ReplayShare;
  let canvas: ReturnType<typeof graph> | null = null;
  let drawers: ReturnType<typeof notes.install>;
  let cancelPlayback: (() => void) | undefined;
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  let returnChip: HTMLButtonElement | undefined;
  const imports = new ArchiveImports(show);
  let ready = $state(false);
  let update = $state(0);

  const camera: Camera = {
    get held() {
      return held;
    },
    hold() {
      held = true;
    },
  };

  function clearHover() {
    clearTimeout(hoverTimer);
    hover = null;
  }

  function pause() {
    cancelPlayback?.();
    cancelPlayback = undefined;
    playing = false;
  }

  function play() {
    menu.hidePopover();
    if (playing) {
      pause();
      return;
    }
    dismiss();
    if (cursor === events.length - 1)
      cursor = events.findIndex((event) => event.type === "start");
    playing = true;
    cancelPlayback = playTimeline(
      events,
      cursor,
      (index) => {
        cursor = index;
      },
      pause,
    );
  }

  function end() {
    menu.hidePopover();
    pause();
    dismiss();
    held = false;
    cursor = events.length - 1;
    update++;
  }

  function dismiss() {
    clearHover();
    if (report.contains(panel)) {
      if (panel.matches(":popover-open")) panel.hidePopover();
      panel.removeAttribute("popover");
      panelHome.append(panel);
      if (report.open) returnChip?.focus({ preventScroll: true });
      returnChip = undefined;
    }
    selected = null;
    expanded = false;
    canvas?.select(null);
  }

  function inspect(id: string, trigger?: HTMLButtonElement) {
    if (!view?.records[id]) return;
    clearHover();
    pause();
    held = true;
    if (trigger) returnChip = trigger;
    if (report.open) {
      if (!report.contains(panel)) {
        panel.popover = "manual";
        report.append(panel);
      }
    } else drawers.reveal(id);
    expanded = false;
    flushSync(() => {
      selected = id;
    });
    canvas?.select(view.focus.get(id) ?? id);
    panel.scrollTop = 0;
    if (report.open) {
      if (!panel.matches(":popover-open")) panel.showPopover();
      query("#dismiss").focus({ preventScroll: true });
    } else panel.scrollIntoView({ block: "nearest" });
  }

  function closeReport() {
    if (report.contains(panel)) dismiss();
    report.close();
  }

  function openReport() {
    if (!reportContent) return;
    menu.hidePopover();
    copyStatus = "";
    report.showModal();
    query(".report-sheet").scrollTop = 0;
  }

  async function copyReport() {
    const activeReport = reportContent;
    const summary = query("#report-summary");
    const text = [
      query("#report-title").textContent,
      ...Array.from(
        summary.querySelectorAll<HTMLElement>(":scope > *"),
        (node) =>
          node.id === "report-source"
            ? [
                node.innerText,
                ...Array.from(node.querySelectorAll("a"), (link) => link.href),
              ].join("\n")
            : node.innerText,
      ),
      ...Array.from(
        report.querySelectorAll<HTMLElement>("#verification p"),
        (p) => p.innerText,
      ),
    ]
      .filter(Boolean)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      if (report.open && activeReport === reportContent)
        copyStatus = t("Copied");
    } catch {
      if (report.open && activeReport === reportContent)
        copyStatus = t("Couldn’t copy. Select and copy the report text.");
    }
  }

  function clearCase() {
    pause();
    dismiss();
    closeReport();
    share.close();
    canvas?.destroy();
    canvas = null;
    camera.arrange = undefined;
    camera.positions = undefined;
    held = false;
    conversation.scrollTop = 0;
  }

  function show(restored: Archive, link?: string) {
    clearCase();
    archive = restored;
    cursor = timeline(restored).length - 1;
    activeLink = link;
  }

  function clearArchive() {
    imports.cancel();
    activeLink = undefined;
    clearCase();
    drawers.hideAll();
    menu.hidePopover();
    archive = null;
    cursor = 0;
  }
  function reset() {
    clearArchive();
    if (location.hash)
      history.replaceState(null, "", location.pathname + location.search);
  }

  function save() {
    menu.hidePopover();
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(archive, null, 2)], {
        type: "application/json",
      }),
    );
    const link = document.createElement("a");
    link.download = "investigation.json";
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url));
  }

  function bindHover(cards: object) {
    for (const id of Object.keys(cards)) {
      const node = document.getElementById("node-" + id)!;
      node.onpointerenter = (event) => {
        if (
          event.pointerType === "touch" ||
          event.buttons ||
          selected ||
          report.open
        )
          return;
        hoverTimer = setTimeout(() => {
          if (node.isConnected && !selected && !report.open)
            hover = { id, above: node.dataset.below === "false" };
        }, 550);
      };
      node.onpointerleave = clearHover;
      node.addEventListener("pointerdown", clearHover);
    }
  }

  let scroll = 0;
  let logFocus: string | undefined;
  $effect.pre(() => {
    if (!ready || route === "methodology") return;
    view;
    scroll = conversation.scrollTop;
    const focused = document.activeElement;
    logFocus =
      focused instanceof HTMLElement && conversation.contains(focused)
        ? focused.dataset.node
        : undefined;
  });

  $effect(() => {
    if (!ready || route === "methodology") return;
    const current = view;
    update;
    untrack(() => {
      clearHover();
      const focused = document.activeElement;
      const focusId =
        focused instanceof HTMLElement && map.contains(focused)
          ? focused.id
          : undefined;
      const previous = canvas?.snapshot();
      canvas?.destroy();
      canvas = null;
      if (!current) {
        return;
      }
      conversation.scrollTop = scroll;
      canvas = graph(map, (id) => inspect(id), dismiss, current.cards, {
        previous,
        camera,
        redraw: () => update++,
      });
      bindHover(current.cards);
      if (selected && current.records[selected]) {
        canvas.select(current.focus.get(selected) ?? selected);
      } else if (selected) dismiss();
      if (focusId)
        document.getElementById(focusId)?.focus({ preventScroll: true });
      if (logFocus)
        conversation
          .querySelector<HTMLElement>(
            '[data-node="' + CSS.escape(logFocus) + '"]',
          )
          ?.focus({ preventScroll: true });
    });
  });

  $effect(() => {
    if (ready) {
      document.body.dataset.verdict = verdict ?? "";
      if (!reportContent && report.open) closeReport();
    }
  });

  onMount(() => {
    const lifecycle = new AbortController();
    const { signal } = lifecycle;
    let bindings: AbortController;
    function connect() {
      bindings = new AbortController();
      const { signal } = bindings;
      map = query(".canvas .map");
      panel = workspaceDetail();
      panelHome = panel.parentElement!;
      conversation = query("#conversation");
      menu = query("#menu");
      report = query("#report");
      drawers = notes.install();
      document.body.classList.add("investigation");
      map.style.removeProperty("--card-width");

      report.addEventListener(
        "close",
        () => {
          if (report.contains(panel)) dismiss();
        },
        { signal },
      );
      report.addEventListener(
        "cancel",
        (event) => {
          if (report.contains(panel)) {
            event.preventDefault();
            dismiss();
          }
        },
        { signal },
      );
      report.addEventListener(
        "click",
        (event) => {
          if (event.target !== report) return;
          const { left, right, top, bottom } = report.getBoundingClientRect();
          if (
            event.clientX < left ||
            event.clientX > right ||
            event.clientY < top ||
            event.clientY > bottom
          )
            closeReport();
        },
        { signal },
      );
    }
    connect();
    notes.open = !compact.matches;
    workbenchControls.reconnect = () => {
      if (map.isConnected && report.isConnected) return;
      bindings.abort();
      if (report.contains(panel)) {
        panel.removeAttribute("popover");
        panelHome.append(panel);
        returnChip = undefined;
      }
      drawers.destroy();
      connect();
      update++;
    };
    document.addEventListener(
      "keydown",
      (event) => {
        if (
          route === "methodology" ||
          event.key !== "Escape" ||
          document.querySelector(":modal,:popover-open")
        )
          return;
        if (!drawers.escape(!inspectionVisible)) dismiss();
      },
      { signal },
    );
    compact.addEventListener(
      "change",
      () => {
        drawers.hideAll();
        if (archive) update++;
      },
      { signal },
    );

    const methodology = mountMethodology();

    function readRoute(first = false) {
      imports.cancel();
      const hash = location.hash;
      const onMethodology = hash === "#methodology";
      menu.hidePopover();
      clearHover();
      if (onMethodology) {
        closeReport();
        archivedInspector = view;
        route = "methodology";
        methodology.showMethodology(true);
      } else {
        methodology.showMethodology(false);
        route = "investigation";
        archivedInspector = null;
      }
      if (hash.startsWith("#run=")) {
        if (hash === activeLink && archive) return;
        if (archive) clearArchive();
        void imports.restore(
          () => readLink(hash),
          "Couldn’t open this link. Ask for the full link or the JSON file.",
          hash,
        );
      } else if (first) {
        const embedded = document.querySelector("#recording");
        if (embedded)
          void imports.restore(
            async () => loadArchive(JSON.parse(embedded.textContent ?? "")),
            "Couldn’t open this investigation. Check the file and its version.",
          );
      }
    }
    window.addEventListener(
      "hashchange",
      () => {
        readRoute();
      },
      { signal },
    );
    if (initial) show(initial);
    ready = true;
    readRoute(!initial);

    return () => {
      workbenchControls.reconnect = undefined;
      lifecycle.abort();
      bindings.abort();
      imports.cancel();
      pause();
      clearHover();
      methodology.destroy();

      drawers.destroy();
      canvas?.destroy();
      document.body.classList.remove("investigation");
      delete document.body.dataset.verdict;
    };
  });
</script>

{#snippet status()}
  <div
    class="case flex min-w-0 flex-1 border-0 items-center gap-2.5 max-[760px]:gap-1"
    hidden={!archive}
  >
    <div
      class="flex flex-1 flex-wrap items-center justify-center gap-2 text-center font-mono text-sm max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:text-[11px]"
      role="status"
    >
      {#if verdict}
        <strong
          class="font-display text-[32px] leading-none font-semibold tracking-[-0.03em] text-[var(--verdict,var(--a))] max-[959px]:wrap-anywhere max-[959px]:text-[19px]"
        >
          {t(
            verdict === "Conflicting Evidence/Cherrypicking"
              ? "Conflicting"
              : verdict,
          )}
        </strong>
      {:else}{view?.status ?? ""}{/if}
    </div>
  </div>
{/snippet}

{#snippet actions()}
  <button type="button" hidden={!archive} onclick={play}>
    {@html icon(playing ? "pause" : "play")}<span>
      {playing ? "Pause" : "Replay"}
    </span>
  </button>
  <button type="button" hidden={!archive || !hasEnd} onclick={end}>
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M5 5l11 7-11 7zM19 5v14" />
    </svg><span>End</span>
  </button>
  <button type="button" hidden={!archive} onclick={save}>
    {@html icon("download")}<span>Save JSON</span>
  </button>
  <button type="button" id="reset" hidden={!archive} onclick={reset}>
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M4 10a8 8 0 1 1 1 7M4 4v6h6" />
    </svg><span>{t("Reset")}</span>
  </button>
{/snippet}

{#snippet trigger()}
  <button
    type="button"
    id="open-report"
    hidden={!reportContent}
    onclick={openReport}
  >
    {t("Open report")}
  </button>
{/snippet}

{#snippet reportBody()}
  <ReplayReport content={reportContent} {inspect} />
  <div id="trail"></div>
{/snippet}

{#snippet reportView()}
  <Report
    live={false}
    replay={{
      content: reportBody,
      close: closeReport,
      copy: copyReport,
      copyStatus,
      language: locale.language,
      dismissLabel: t("Dismiss"),
      copyLabel: t("Copy report"),
    }}
  />
{/snippet}

{#snippet inspector()}
  {#if inspected && inspection?.records[inspected]}
    <ReplayInspector
      view={inspection}
      id={inspected}
      {expanded}
      inspect={(id) => inspect(id)}
    />
  {/if}
{/snippet}

{#snippet log()}
  <ReplayLog
    entries={view?.entries ?? []}
    {selected}
    inspect={(id) => inspect(id)}
  />
{/snippet}

<main id="workbench" hidden={route === "methodology"}>
  <Header
    initialLogo={logo}
    {status}
    replay={{
      menu: actions,
      share: () => {
        void share.open();
      },
      shareLabel: t("Share"),
      visible: !!archive,
    }}
  />
  <ReplayImport visible={!archive} {imports} />
  {#snippet notebook()}<Journal
      state={notes}
      cards={view?.cards ?? {}}
      select={(id) => inspect(id)}
      {selected}
      logLabel={t(
        ["en", "pt"].includes(locale.code) ? "Log" : "Investigation log",
      )}
      nodesLabel={t("Nodes")}
    >
      {@render log()}
    </Journal>{/snippet}
  <GraphWorkspace
    {notes}
    {notebook}
    visible={!!archive}
    replay={{
      inspector,
      report: reportView,
      trigger,
      notesTitle: t("Investigation log"),
      connections: t("Connections"),
      expanded,
      detailHidden: !inspectionVisible,
      detailInert: !!hover && !selected,
      detailAbove: hover?.above,
      dismiss: () => {
        if (route !== "methodology") dismiss();
      },
      toggleConnections: () => {
        if (route !== "methodology") expanded = !expanded;
      },
    }}
  />
</main>
<Methodology back={activeLink ?? "#start"} />
<Overlays live={false} />
<ReplayShare {archive} {t} bind:this={share} />
