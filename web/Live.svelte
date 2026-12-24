<script lang="ts">
  import { transfers } from "./transfers.svelte.ts";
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
  import CaseStatus from "./CaseStatus.svelte";
</script>

<main id="workbench">
  <Header
    transfer={transfers}
    t={workspace.t}
    spending={workspace.spending}
    onReplay={() => workspace.toggle()}
    logStyle={workspace.logStyle}
    onStyle={(value) => workspace.setLogStyle(value)}
    readonly={workspace.view?.readOnly}
    canReplay={workspace.actions?.replay}
    canExport={!!workspace.view && !workspace.playback}
  >
    {#snippet status()}<CaseStatus />{/snippet}
  </Header><Home /><Settings /><Library /><CaseDialogs /><GraphWorkspace
    visible={!!workspace.view}
  >
    {#snippet report()}<LiveReport />{/snippet}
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
      <form
        id="compose"
        hidden={!workspace.actions?.compose}
        class="m-3 shrink-0 rounded-xl border border-line bg-panel overflow-hidden"
      >
        <div
          id="target-row"
          class="row p-2 gap-2 max-h-[12vh] overflow-auto"
          hidden
        >
          <span
            id="target"
            class="min-w-0 wrap-anywhere flex-1 text-[13px] text-accent"
          ></span><button
            class="control compact"
            id="clear"
            type="button"
            aria-label="Remove target"
          >
            ×
          </button>
        </div>
        <div class="flex items-end p-[5px] gap-1">
          <textarea
            id="message"
            class="flex-1 min-w-0 py-[6px] px-[7px] font-body text-[14px] leading-[20px] bg-transparent max-h-[22vh] overflow-x-hidden placeholder-shown:truncate"
            aria-label="Message to the investigator"
            placeholder="Ask about #04 or correct a detail"
            rows="1"
            required></textarea>
          <button id="send" class="control compact primary">Send</button>
        </div>
      </form>{/snippet}
  </GraphWorkspace>
</main>
<main id="token-page" hidden>
  <div id="token-nav">
    <a id="tokens-back" href="#start">← Back to Armillary</a><button
      id="token-theme"
      class="control compact"
    >
      Switch theme
    </button>
  </div>
  <section id="tokens"></section>
</main>
<Methodology live /><Overlays live />
