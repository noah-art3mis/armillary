<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import { transfers } from "./transfers.svelte.ts";
  import { homeState } from "./home-state.svelte.ts";
  import { workspace } from "./workspace.svelte.ts";
  import Header from "../ui/Header.svelte";
  import GraphWorkspace from "../ui/GraphWorkspace.svelte";
  import Methodology from "../ui/Methodology.svelte";
  import Overlays from "../ui/Overlays.svelte";
  import Home from "./Home.svelte";
  import Settings from "./Settings.svelte";
  import Library from "./Library.svelte";
  import CaseDialogs from "./CaseDialogs.svelte";
  import LiveReport from "./LiveReport.svelte";
  import MessageComposer from "./MessageComposer.svelte";
  let dialogs: CaseDialogs;
  import CaseStatus from "./CaseStatus.svelte";
  let header: Header;
  let back = $state("#start");
  let reportDialog: LiveReport;
</script>

<main id="workbench">
  <Header
    bind:this={header}
    rememberRoute={() => (back = location.hash || "#start")}
    transfer={transfers}
    t={workspace.t}
    spending={workspace.spending}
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
    {#snippet status()}<CaseStatus
        editBudget={() => dialogs.editBudget()}
      />{/snippet}
  </Header><Home /><Settings /><Library /><CaseDialogs
    bind:this={dialogs}
  /><GraphWorkspace visible={!!workspace.view}>
    {#snippet report()}<LiveReport bind:this={reportDialog} />{/snippet}
    {#snippet summary()}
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
        class="control compact primary report-link"
      >
        {workspace.t(
          workspace.snapshot?.verdict ? "Open report" : "Provisional report",
        )}
      </button>
    {/snippet}
    {#snippet journal()}<div
        id="investigation-sheet"
        class="flex min-h-0 flex-1 flex-col"
      ></div>
      <MessageComposer />{/snippet}
  </GraphWorkspace>
</main>
<main id="token-page" hidden>
  <div id="token-nav">
    <a id="tokens-back" href={back}>← Back to Armillary</a><button
      id="token-theme"
      onclick={() => {
        header.toggleTheme();
        workspace.refreshTokens();
      }}
      class="control compact"
    >
      {labels.t("Switch theme")}
    </button>
  </div>
  <section id="tokens"></section>
</main>
<Methodology {back} live /><Overlays live />
