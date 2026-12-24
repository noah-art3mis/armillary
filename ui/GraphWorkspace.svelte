<script lang="ts">
  import type { Snippet } from "svelte";
  import Report from "./Report.svelte";
  let { journal }: { journal?: Snippet } = $props();
  const live = $derived(!!journal);
</script>

<section id="example" hidden>
  <div class="canvas">
    <div
      class="graph-controls flex flex-wrap items-center justify-center gap-1 pt-3"
      role="group"
      aria-label="Graph layout"
    >
      <div class="control-row">
        <button class={{ quiet: live }} data-layout="Pyramid">
          <span aria-hidden="true">△</span> Pyramid
        </button>
        {#if !live}
          <button data-layout="Radial">
            <span aria-hidden="true">◎</span> Radial
          </button>
        {/if}
        <button class={{ quiet: live }} data-layout="Constellation">
          <span aria-hidden="true">✺</span> Constellation
        </button>
      </div>
      <div class="control-row">
        {#if live}<button
            id="open-investigation"
            class="quiet"
            aria-pressed="true"
          >
            Investigation
          </button><button
            id="open-evidence"
            class="quiet"
            aria-pressed="false"
          >
            Evidence
          </button><button
            id="view-knowledge"
            class="quiet"
            aria-haspopup="dialog"
            aria-controls="knowledge-view"
          >
            Browse
          </button><button
            id="branches-toggle"
            class="quiet"
            aria-label="Expand all branches"
            title="Expand all branches"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M6 9l6-6 6 6M6 15l6 6 6-6" />
            </svg><span>Expand all</span>
          </button>{/if}
        <button
          id="notes-toggle"
          class="quiet"
          aria-expanded="false"
          aria-controls="notes"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linejoin="round"
          >
            <path d="M4 5h6v8l-4 6H3l3-6H3V5zm11 0h6v8l-4 6h-3l3-6h-3V5z" />
          </svg>
          Investigation log
        </button>
      </div>
      <button hidden id="open-report">Open report</button>
    </div>
    {#if live}<div id="case-summary">
        <!-- svelte-ignore a11y_missing_content (populated from the active document before display) -->
        <h2 id="case-title"></h2>
      </div>{/if}
    <div class="relative">
      <div class="left relative min-w-0">
        <div class="relative">
          <div class="map relative">
            <div class="plane absolute inset-0">
              <svg class="absolute inset-0 size-full" aria-hidden="true"></svg>
            </div>
          </div>
          <section
            hidden
            id="detail"
            aria-labelledby="detail-title"
            class="z-10 rounded-lg p-4"
          >
            <button class="close" type="button" id="dismiss" aria-label="Close"
            ></button>
            <div id="inspector" aria-live="polite"></div>
            <div class="mt-3 flex items-center gap-4">
              <button id="connections">Connections</button>
              {#if live}<button id="expand">Expand branch</button>{/if}
            </div>
          </section>
        </div>
        <div class="minimap-slot">
          {#if !live}
            <div class="trace-tools">
              <button id="trace">Trace evidence</button><button
                id="skip"
                hidden
              >
                Skip
              </button>
            </div>
          {/if}
          <button
            id="center-map"
            data-camera="center-map"
            title="Recenter (Home)"
          >
            Recenter
          </button>
          <div class="zoom-tools">
            <button id="zoom-out" data-camera="zoom-out" aria-label="Zoom out">
              −
            </button><button
              id="pan-mode"
              data-camera="pan-mode"
              aria-pressed="false"
            >
              Pan
            </button><button
              id="zoom-in"
              data-camera="zoom-in"
              aria-label="Zoom in"
            >
              +
            </button>
          </div>
          <button
            id="minimap"
            data-camera="minimap"
            aria-label="Minimap"
            title="Click to navigate"
          >
            <svg viewBox="0 0 100 60" aria-hidden="true">
              <g></g>
              <rect />
            </svg>
          </button>
        </div>
      </div>
      <div class="notes-slot">
        <aside id="notes" hidden inert aria-labelledby="notes-title">
          <div class="flex items-center justify-between pl-4 pr-14 py-4">
            <h3 id="notes-title">Investigation log</h3>
            {#if live}<button id="activity" aria-pressed="false">
                All activity
              </button>{/if}
            <button class="close" id="notes-close" aria-label="Close"></button>
          </div>
          {#if journal}{@render journal()}{:else}
            <div id="journal-tabs" role="tablist" aria-labelledby="notes-title">
              <button
                id="log-tab"
                role="tab"
                aria-controls="log-panel"
                aria-selected="true"
              >
                Log
              </button>
              <button
                id="nodes-tab"
                role="tab"
                aria-controls="node-index"
                aria-selected="false"
                tabindex="-1"
              >
                Nodes
              </button>
            </div>
            <div id="log-panel" role="tabpanel" aria-labelledby="log-tab">
              <div id="conversation"></div>
            </div>
            <div
              id="node-index"
              role="tabpanel"
              aria-labelledby="nodes-tab"
              hidden
            ></div>
          {/if}
        </aside>
      </div>
    </div>
    <Report {live} />
  </div>
</section>
