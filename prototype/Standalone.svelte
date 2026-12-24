<script lang="ts">
  import { flushSync } from "svelte";
  import { element } from "../web/elements.ts";
  import { graph } from "./graph.ts";
  import { nodePreview } from "./preview.ts";
  import { returnSteps } from "./session.ts";
  import Reader from "./Reader.svelte";
  import Relationships from "./Relationships.svelte";
  import References from "./References.svelte";
  import Conversation from "./Conversation.svelte";
  import Journal from "./Journal.svelte";
  import { Journal as JournalState } from "./journal.svelte.ts";
  import { records, updates } from "./session.ts";
  import { caseGraph, relationships as links } from "./connections.ts";
  import { onDestroy } from "svelte";
  import Header from "../ui/Header.svelte";
  import GraphWorkspace from "../ui/GraphWorkspace.svelte";
  import Methodology from "../ui/Methodology.svelte";
  import Overlays from "../ui/Overlays.svelte";
  import Start from "./Start.svelte";
  import type { SubmittedSource } from "./source.ts";
  import type { Archive } from "../replay/archive.ts";
  const notes = new JournalState();
  let active = $state("main"),
    inspected = $state<string>(),
    above = $state<boolean>();
  const download = URL.createObjectURL(
    new Blob([JSON.stringify(caseGraph, null, 2)], {
      type: "application/ld+json",
    }),
  );
  onDestroy(() => URL.revokeObjectURL(download));
  const relations = $derived(links(active));
  let follow: (id: string) => void, dismiss: () => void;
  function display(id?: string, previewAbove?: boolean) {
    inspected = id;
    above = previewAbove;
  }
  function dialog() {
    return document.querySelector<HTMLDialogElement>("#relations")!;
  }
  let { show }: { show: (archive: Archive) => Promise<void> } = $props();
  import { ArchiveImports } from "../replay/imports.svelte.ts";
  const imports = new ArchiveImports((data) => show(data));
  let source = $state.raw<SubmittedSource>();
  let route = $state("#start"),
    back = $state("#start");
  const example = $derived(route === "#springfield");
  const custom = $derived(!!source && route === source.route);
  let tracing = $state(false);
  let trace: () => void, finish: () => void;
  function setTracing(value: boolean) {
    const prior = tracing;
    tracing = value;
    return prior;
  }
  function navigate(hash: string) {
    imports.cancel();
    if (hash.startsWith("#source") && hash !== source?.route) {
      hash = "#start";
      history.replaceState(null, "", hash);
    }
    route = hash;
    if (hash !== "#methodology") back = example || custom ? hash : "#start";
    return { example, methodology: hash === "#methodology" };
  }
  function submit(next: SubmittedSource) {
    source = next;
    location.hash = next.route;
  }
  $effect(() => {
    const url = source?.download;
    if (url) return () => URL.revokeObjectURL(url);
  });
  let initialized = false;
  function mountWorkspace() {
    const lifecycle = new AbortController();
    const { signal } = lifecycle;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    function draw() {
      return graph(
        document.querySelector<HTMLElement>("#example .map")!,
        inspect,
        () => dismiss(),
        records,
        { redraw },
      );
    }
    let canvas = draw();
    function redraw() {
      canvas.destroy();
      canvas = draw();
      canvas.select(active);
      bind(records);
    }
    let frame: number;
    const detail = element("detail");

    follow = (id: string) => {
      drawers.reveal(id);
      inspect(id);
    };
    const drawers = notes.install();
    function select(id: string) {
      active = id;
      canvas.select(id);
    }
    const { clear: clearHover, bind } = nodePreview(
      {
        inspecting: () => !!inspected,
        previewing: () => above !== undefined,
        display,
      },
      renderDetail,
    );
    bind(records);

    function inspect(id: string) {
      clearHover();
      element<HTMLDialogElement>("report").close();
      stop();
      select(id);
      renderDetail(id);
      detail.scrollIntoView({ block: "nearest" });
      element("node-" + id).scrollIntoView({ block: "nearest" });
    }
    function renderDetail(id: string, above?: boolean) {
      flushSync(() => display(id, above));
      detail.scrollTop = 0;
    }
    dismiss = () => {
      clearHover();
      if (detail.contains(document.activeElement)) element("node-" + active).focus();
      display();
    };
    document.addEventListener(
      "keydown",
      (event) => {
        if (document.body.hasAttribute("data-offline")) return;
        if (
          event.key === "Escape" &&
          !document.querySelector(":modal, :popover-open")
        ) {
          if (!drawers.escape(!inspected)) dismiss();
        }
      },
      { signal },
    );
    const layers = returnSteps();
    function stop() {
      cancelAnimationFrame(frame);
      if (setTracing(false)) canvas.fill([]);
    }
    finish = () => {
      stop();
      canvas.fill(layers.flat());
      select("main");
    };
    trace = () => {
      dismiss();
      canvas.recenter();
      if (motion.matches) return finish();
      setTracing(true);
      const duration = 850;
      const start = performance.now();
      function tick(now: number) {
        const position = Math.max(0, now - start) / duration;
        const step = Math.floor(position);
        if (step >= layers.length) return finish();
        canvas.fill(
          layers.slice(0, step).flat(),
          layers[step],
          position - step,
        );
        frame = requestAnimationFrame(tick);
      }
      tick(start);
    };
    motion.addEventListener(
      "change",
      () => {
        if (motion.matches && tracing) finish();
      },
      { signal },
    );

    function read() {
      const { methodology, example } = flushSync(() => navigate(location.hash));
      element("menu").hidePopover();
      element<HTMLDialogElement>("source-dialog").close();
      clearHover();
      if (!methodology && !example) dismiss();
      if (!example) {
        drawers.hideAll();
        stop();
        element<HTMLDialogElement>("report").close();
        element<HTMLDialogElement>("relations").close();
        element<HTMLDetailsElement>("appearance").open = false;
      }

      document.title = methodology ? "Methodology · Armillary" : "Armillary";
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", read, { signal });
    select(active);
    if (!initialized) {
      initialized = true;
      read();
    }

    return () => {
      lifecycle.abort();
      stop();
      clearHover();
      canvas.destroy();
      drawers.destroy();
    };
  }
</script>

<main id="workbench" hidden={route === "#methodology"}>
  <Header {download} home={!example && !custom} canExport={example} /><Start
    {submit}
    visible={!example && !custom}
    {imports}
  />{#snippet inspector()}{#if inspected}<Reader
        id={inspected}
      />{/if}{/snippet}
  {#snippet references(ids: string[])}<References
      {ids}
      select={(id) => follow(id)}
    />{/snippet}
  {#snippet notebook()}<Journal
      state={notes}
      cards={records}
      selected={active}
      select={(id) => follow(id)}
    >
      <Conversation
        history={updates}
        selected={active}
        select={(id) => follow(id)}
      />
    </Journal>{/snippet}
  <GraphWorkspace
    onWorkspaceMount={mountWorkspace}
    {notes}
    {notebook}
    {references}
    detail={{
      inspector,
      visible: !!inspected,
      above,
      dismiss: () => dismiss(),
      connections: () => dialog().showModal(),
    }}
    visible={example}
    trace={{ tracing, start: () => trace(), finish: () => finish() }}
  />
  <section
    hidden={!custom}
    id="custom-source"
    class="wrap-anywhere mx-auto max-w-3xl p-6"
  >
    <div class="flex flex-wrap items-center gap-4">
      <h2>Source · S1</h2>
      <small id="source-context">{source?.context ?? ""}</small>
    </div>
    <p id="source-copy" class="my-5 whitespace-pre-wrap">
      {source?.text ?? ""}
    </p>
    <div id="source-links" class="grid gap-2">
      {#each source?.links ?? [] as url (url)}<a
          href={url}
          target="_blank"
          rel="noreferrer"
        >
          {url}
        </a>{/each}
    </div>
    <div id="source-photos" class="my-4 grid gap-2">
      {#each source?.photos ?? [] as photo (photo)}<img
          src={photo.src}
          alt={photo.alt}
        />{/each}
    </div>
    <p>
      This source stays in this tab. Armillary won’t open links, read text from
      images or check it automatically.
    </p>
    <a id="source-download" href={source?.download} download="source.jsonld">
      Download source
    </a>
  </section>
</main>
<Methodology visible={route === "#methodology"} {back} /><Overlays
  live={false}
  title={"Connections · " + relations.name}
>
  {#snippet relationships()}<Relationships
      id={active}
      sections={relations.sections}
      select={(id) => {
        dialog().close();
        follow(id);
      }}
    />{/snippet}
</Overlays>
