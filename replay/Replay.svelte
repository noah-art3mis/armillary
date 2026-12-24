<script lang="ts">
  import { flushSync, onMount, untrack, type Snippet } from "svelte";
  import Header from "../ui/Header.svelte";
  import GraphWorkspace from "../ui/GraphWorkspace.svelte";
  import Methodology from "../ui/Methodology.svelte";
  import Overlays from "../ui/Overlays.svelte";
  import ReplayDialog from "./ReplayDialog.svelte";
  import { nodePreview } from "../prototype/preview.ts";
  import type { Logo } from "../prototype/chrome.ts";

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
  let inReport = $state(false);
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
  let conversation: HTMLElement;
  let dialog: ReplayDialog;
  let share: ReplayShare;
  let canvas: ReturnType<typeof graph> | null = null;
  let drawers: ReturnType<typeof notes.install>;
  let cancelPlayback: (() => void) | undefined;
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

  const { clear: clearHover, bind: bindHover } = nodePreview(
    {
      inspecting: () => !!selected,
      previewing: () => !!hover,
      display: () => {
        hover = null;
      },
    },
    (id, above) => {
      hover = { id, above };
    },
  );

  function pause() {
    cancelPlayback?.();
    cancelPlayback = undefined;
    playing = false;
  }

  function play() {
    query("#menu").hidePopover();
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
    query("#menu").hidePopover();
    pause();
    dismiss();
    held = false;
    cursor = events.length - 1;
    update++;
  }

  function dismiss() {
    clearHover();
    if (inReport && dialog?.isOpen())
      returnChip?.focus({ preventScroll: true });
    resetReference();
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
    if (!dialog.isOpen()) drawers.reveal(id);
    expanded = false;
    flushSync(() => {
      inReport = dialog.isOpen();
      selected = id;
    });
    const panel = query("#detail");
    canvas?.select(view.focus.get(id) ?? id);
    panel.scrollTop = 0;
    if (inReport) {
      query("#dismiss").focus({ preventScroll: true });
    } else panel.scrollIntoView({ block: "nearest" });
  }

  function resetReference() {
    inReport = false;
    returnChip = undefined;
  }
  function openReport() {
    query("#menu").hidePopover();
    dialog.open();
  }
  function clearCase() {
    pause();
    dismiss();
    dialog?.close();
    share.close();
    canvas?.destroy();
    canvas = null;
    camera.arrange = undefined;
    camera.positions = undefined;
    held = false;
    if (conversation) conversation.scrollTop = 0;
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
    query("#menu").hidePopover();
    archive = null;
    cursor = 0;
  }
  function reset() {
    clearArchive();
    if (location.hash)
      history.replaceState(null, "", location.pathname + location.search);
  }

  function save() {
    query("#menu").hidePopover();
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
      if (!reportContent && dialog?.isOpen()) dialog?.close();
    }
  });

  function mountWorkspace() {
    map = query("#example .map");
    conversation = query("#conversation");
    drawers = notes.install();
    map.style.removeProperty("--card-width");
    ready = true;
    update++;
    return () => {
      ready = false;
      clearHover();
      drawers.destroy();
      canvas?.destroy();
      canvas = null;
    };
  }
  onMount(() => {
    const lifecycle = new AbortController();
    const { signal } = lifecycle;
    document.body.classList.add("investigation");
    notes.open = !compact.matches;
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

    function readRoute(first = false) {
      imports.cancel();
      const hash = location.hash;
      const onMethodology = hash === "#methodology";
      query("#menu").hidePopover();
      clearHover();
      if (onMethodology) {
        dialog?.close();
        archivedInspector = view;
        route = "methodology";
      } else {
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

    readRoute(!initial);

    return () => {
      lifecycle.abort();

      imports.cancel();
      pause();
      clearHover();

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
    class="bg-accent text-paper font-semibold"
    hidden={!reportContent}
    onclick={openReport}
  >
    {t("Open report")}
  </button>
{/snippet}

{#snippet reportView(detail: Snippet)}<ReplayDialog
    bind:this={dialog}
    reference={inReport ? detail : undefined}
    {reportContent}
    {inspect}
    {locale}
    {dismiss}
    onunmount={resetReference}
  />{/snippet}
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
    onWorkspaceMount={mountWorkspace}
    {notes}
    {notebook}
    visible={!!archive}
    replay={{
      inspector,
      inReport,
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
<Methodology visible={route === "methodology"} back={activeLink ?? "#start"} />
<Overlays live={false} />
<ReplayShare {archive} {t} bind:this={share} />
