<script lang="ts">
  import Header from "../ui/Header.svelte";
  import GraphWorkspace from "../ui/GraphWorkspace.svelte";
  import Methodology from "../ui/Methodology.svelte";
  import Overlays from "../ui/Overlays.svelte";
  import Home from "./Home.svelte";
  import Settings from "./Settings.svelte";
  import Library from "./Library.svelte";
  import CaseDialogs from "./CaseDialogs.svelte";
  import CaseStatus from "./CaseStatus.svelte";
</script>

<main id="workbench">
  <Header>{#snippet status()}<CaseStatus />{/snippet}</Header><Home /><Settings
  /><Library /><CaseDialogs /><GraphWorkspace>
    {#snippet journal()}<div
        id="investigation-sheet"
        class="flex min-h-0 flex-1 flex-col"
      ></div>
      <form
        id="compose"
        class="m-3 shrink-0 rounded-xl border border-line bg-panel overflow-hidden"
      >
        <div id="target-row" class="row max-h-[12vh] overflow-auto" hidden>
          <span
            id="target"
            class="min-w-0 wrap-anywhere flex-1 text-[13px] text-accent"
          ></span><button id="clear" type="button" aria-label="Remove target">
            ×
          </button>
        </div>
        <div class="flex items-end p-[5px] gap-1">
          <textarea
            id="message"
            aria-label="Message to the investigator"
            placeholder="Ask about #04 or correct a detail"
            rows="1"
            required></textarea>
          <button id="send" class="primary">Send</button>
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
<Methodology /><Overlays live />
