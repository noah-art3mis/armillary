<script lang="ts">
  import { reportLink } from "./sheet-controls.ts";
  import { labels } from "../ui/labels.svelte.ts";
  import { transfers } from "./transfers.svelte.ts";
  import { homeState } from "./home-state.svelte.ts";
  import { workspace } from "./workspace.svelte.ts";
  import Header from "../ui/Header.svelte";
  import GraphWorkspace from "../ui/GraphWorkspace.svelte";
  import Methodology from "../ui/Methodology.svelte";
  import Overlays from "../ui/Overlays.svelte";
  import BenchmarkPicker from "./BenchmarkPicker.svelte";
  import type { Logo } from "../prototype/chrome.ts";
  let logo = $state<Logo>("Original");
  let benchmarks: BenchmarkPicker;
  function showBenchmarks() {
    if (!homeState.submitting && homeState.actions && homeState.api)
      benchmarks.open({
        api: homeState.api,
        hosted: () => !!homeState.account,
        t: homeState.t,
        openSample: homeState.actions.openSample,
      });
  }
  import Home from "./Home.svelte";
  import Settings from "./Settings.svelte";
  import Library from "./Library.svelte";
  import CaseDialogs from "./CaseDialogs.svelte";
  import LiveReport from "./LiveReport.svelte";
  import MessageComposer from "./MessageComposer.svelte";
  let dialogs: CaseDialogs;
  import Knowledge from "./Knowledge.svelte";
  let knowledge: Knowledge;
  let knowledgeOpen = $state(false);
  import { onDestroy } from "svelte";
  import { graphTools } from "./controls.ts";
  onDestroy(() => homeState.actions?.releaseDraft());
  let statusNode = $state<HTMLDivElement>();
  let toolbar = $state<HTMLDivElement>();
  $effect(() => {
    if (toolbar && statusNode) return graphTools(toolbar, statusNode);
  });
  import CaseLabel from "./CaseLabel.svelte";
  import Spending from "./Spending.svelte";
  import CaseStatus from "./CaseStatus.svelte";
  let header: Header;
  import { MediaQuery } from "svelte/reactivity";
  import InvestigationSheet from "./InvestigationSheet.svelte";
  import Inspector from "./Inspector.svelte";
  import InspectorLinks from "./InspectorLinks.svelte";
  import MethodLinks from "../prototype/MethodLinks.svelte";
  import type { Topic } from "../prototype/methodology.ts";
  import { methodState } from "../ui/method-state.svelte.ts";
  import DesignTokens from "./DesignTokens.svelte";
  import { auditControls } from "./tokens.ts";
  let tokens = $state<HTMLElement>();
  let tokenTheme = $state(false);
  const compact = new MediaQuery("(max-width: 959px)");
  let sheet: InvestigationSheet;
  export function investigationSheet() {
    return sheet;
  }
  export function openReport() {
    reportDialog.open();
  }
  function describeMethod(item: Topic) {
    return workspace.describe?.(
      {
        type: item.kind.toLowerCase(),
        title: item.label,
        detail: item.detail,
        url: item.href,
      },
      item.code,
    );
  }
  import PinnedCard from "./PinnedCard.svelte";
  import { panels } from "./panels.svelte.ts";
  import CitationPreview from "../ui/CitationPreview.svelte";
  let reportDialog: LiveReport;
  function mountGraph() {
    let release: (() => void) | undefined;
    let active = true;
    queueMicrotask(() => {
      if (active) release = workspace.mountGraph();
    });
    return () => {
      active = false;
      release?.();
    };
  }
</script>

<svelte:window
  onkeydowncapture={(event) => {
    if (
      event.key === "Escape" &&
      document.querySelector("dialog:modal:not(#report),#menu:popover-open")
    )
      event.stopPropagation();
  }}
  onhashchange={() =>
    location.hash.startsWith("#sign-in=")
      ? location.reload()
      : workspace.navigate?.()}
  onpagehide={() => workspace.disconnect?.()}
  onpageshow={(event) => {
    if (event.persisted) workspace.navigate?.();
  }}
/>
<svelte:document onkeydown={(event) => workspace.escape?.(event)} />
{#snippet inspector()}
  {#if workspace.detail}{#key workspace.detail.event.id}<Inspector
        {...workspace.detail}
      />{/key}{/if}
{/snippet}
{#snippet label()}<CaseLabel bind:node={statusNode} />{/snippet}
<main
  id="workbench"
  class={[
    "[--notes-width:min(350px,calc(100vw-32px))]",
    homeState.visible && "flex flex-col min-h-dvh isolate relative",
  ]}
  hidden={workspace.route === "methodology"}
  inert={workspace.returning || workspace.route === "tokens"}
>
  <Header
    bind:this={header}
    bind:logo
    {showBenchmarks}
    rememberRoute={() => (workspace.back = location.hash || "#start")}
    transfer={transfers}
    t={workspace.t}
    onReplay={() => workspace.toggle()}
    preference={workspace.preference}
    onLanguage={(value) => workspace.changeLanguage(value)}
    logStyle={workspace.logStyle}
    onStyle={(value) => workspace.setLogStyle(value)}
    readonly={workspace.view?.readOnly}
    canReplay={workspace.actions?.replay}
    canExport={!!workspace.view && !workspace.playback}
    home={homeState.visible}
    hosted={!!homeState.account}
    configured={homeState.configured}
    showLibrary={() => homeState.actions?.showLibrary()}
    showSettings={() => homeState.actions?.showSettings()}
  >
    {#snippet spending()}<Spending />{/snippet}
    {#snippet status()}<CaseStatus
        {label}
        editBudget={() => dialogs.editBudget()}
      />{/snippet}
  </Header><Home {logo} /><Settings /><Library /><BenchmarkPicker
    bind:this={benchmarks}
  /><CaseDialogs bind:this={dialogs} /><Knowledge
    bind:this={knowledge}
    bind:open={knowledgeOpen}
    preview={citationPreview}
  /><GraphWorkspace
    bind:toolbar
    onWorkspaceMount={mountGraph}
    browse={() => knowledge.show()}
    visible={!!workspace.view}
    detail={{
      inspector,
      inReport: panels.inReport,
      visible: !!workspace.detail,
      id: workspace.detail?.event.id,
      dismiss: () => workspace.dismiss(),
      connections: workspace.detail?.actions?.connections,
    }}
    notes={{
      open: workspace.notesOpen,
      covered: compact.current && workspace.notesOpen,
      toggle: () => workspace.showNotes(!workspace.notesOpen),
      close: () => workspace.closeNotes(),
    }}
  >
    {#snippet report(detailView)}<LiveReport bind:this={reportDialog}>
        {#snippet reference()}
          {#if panels.inReport}{@render detailView()}{/if}
          {#if panels.reportOpen}<CitationPreview live {preview} />{/if}
          {#each panels.pins as pin (pin.key)}{#if pin.report}<PinnedCard
                {pin}
              />{/if}{/each}
        {/snippet}
      </LiveReport>{/snippet}
    {#snippet summary()}
      {#if workspace.view?.status === "done"}{@render label()}{/if}
      <h2
        class="w-[min(100%,25em)] min-w-0 p-0 text-left text-pretty wrap-anywhere font-display font-semibold text-[18px] max-[960px]:text-[16px] leading-[1.3]"
        id="case-title"
        title={workspace.view?.title}
      >
        {workspace.view?.title}
      </h2>
      <button
        hidden={!workspace.view}
        id="open-report"
        onclick={() => reportDialog.open()}
        class={[reportLink, "mt-1 w-auto"]}
      >
        {workspace.t(
          workspace.snapshot?.verdict ? "Open report" : "Provisional report",
        )}
      </button>
    {/snippet}
    {#snippet journal()}<div
        id="investigation-sheet"
        class="flex min-h-0 flex-1 flex-col"
      >
        <InvestigationSheet
          bind:this={sheet}
          inspect={(id) => workspace.onInspect(id)}
        />
      </div>
      <MessageComposer />{/snippet}
  </GraphWorkspace>
  {#if !panels.reportOpen && !methodState.visible && !knowledgeOpen}{@render citationPreview()}{/if}
  {#each panels.pins as pin (pin.key)}{#if !pin.report}<PinnedCard
        {pin}
      />{/if}{/each}
</main>
<main
  id="token-page"
  class="fixed inset-0 overflow-auto z-100 bg-paper"
  hidden={workspace.route !== "tokens"}
>
  <div
    id="token-nav"
    class="flex items-center justify-between p-4 border-b border-line"
  >
    <a id="tokens-back" class="text-accent" href={workspace.back}>
      ← Back to Armillary
    </a><button
      id="token-theme"
      onclick={() => {
        header.toggleTheme();
        tokenTheme = !tokenTheme;
      }}
      class="control compact"
    >
      {labels.t("Switch theme")}
    </button>
  </div>
  <section
    id="tokens"
    class="grid grid-cols-2 gap-6 [&>section]:content-start [&>section]:gap-4 [&>section]:p-5 max-[761px]:[&>section]:p-4 [&>section]:border [&>section]:border-line [&>section]:rounded-(--radius-control) [&>section]:bg-panel [&_code]:block [&_code:not(.text-accent)]:text-muted w-[min(100%-2*var(--space-4),1040px)] my-6 mx-auto pb-6 wrap-anywhere max-[761px]:grid-cols-1 max-[761px]:gap-4"
    bind:this={tokens}
  >
    {#if workspace.route === "tokens" && workspace.describe && tokens}{#key tokenTheme}<DesignTokens
          container={tokens}
          describe={workspace.describe}
          {auditControls}
        />{/key}{/if}
  </section>
</main>
{#if methodState.visible && !panels.reportOpen}<CitationPreview
    live
    {preview}
  />{/if}
<Methodology
  visible={workspace.route === "methodology"}
  back={workspace.back}
  live
>
  {#snippet inspector()}
    {#if methodState.item}
      {const details = $derived(describeMethod(methodState.item))}
      {#if details}<Inspector {...details} titleId="detail-title" />{/if}
    {/if}
    {#if methodState.links}<MethodLinks {...methodState.links} />{/if}
  {/snippet}
</Methodology>

{#snippet citationPreview()}<CitationPreview live {preview} />{/snippet}
{#snippet preview()}
  {#if methodState.visible && methodState.preview}
    {const details = $derived(describeMethod(methodState.preview))}
    {#if details}<Inspector {...details} />{/if}
  {:else if workspace.preview}
    {#key workspace.preview.event.id}<Inspector {...workspace.preview} />{/key}
  {/if}
{/snippet}
<Overlays live title={workspace.relations?.title}>
  {#snippet relationships()}
    {#if workspace.relations}<InspectorLinks {...workspace.relations} />{/if}
  {/snippet}
</Overlays>
