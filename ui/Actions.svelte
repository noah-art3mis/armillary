<script module lang="ts">
  import type { HTMLButtonAttributes } from "svelte/elements";
  import { labels } from "./labels.svelte.ts";
  import LibraryIcon from "../web/LibraryIcon.svelte";
  import { icon } from "../web/icons.ts";
  export {
    moreButton,
    menuAction,
    notesButton,
    branchButton,
    zoomButton,
    reportButton,
  };
</script>

{#snippet moreButton(attrs: HTMLButtonAttributes)}
  <button
    type="button"
    aria-label={labels.t("Menu")}
    class="p-[9px] grid place-items-center"
    {...attrs}
  >
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
    >
      <path d="M2 4h16M2 10h16M2 16h16" />
    </svg>
  </button>
{/snippet}

{#snippet menuAction(
  action: "save" | "library" | "settings",
  attrs: HTMLButtonAttributes = {},
)}
  <button type="button" {...attrs}>
    {#if action === "library"}<LibraryIcon /><span>
        {labels.t("Saved investigations")}
      </span>
    {:else if action === "save"}{@html icon("save")}{labels.t("Export data")}
    {:else}{@html icon("settings")}{labels.t("Settings")}{/if}
  </button>
{/snippet}

{#snippet notesButton(
  expanded: boolean,
  attrs: HTMLButtonAttributes,
  title = "Investigation log",
)}
  <button type="button" class="quiet" aria-expanded={expanded} {...attrs}>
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
    {title}
  </button>
{/snippet}

{#snippet branchButton(expanded: boolean, attrs: HTMLButtonAttributes = {})}
  {const label = $derived(
    labels.t(expanded ? "Collapse all branches" : "Expand all branches"),
  )}
  <button
    type="button"
    class="quiet"
    title={label}
    aria-label={label}
    {...attrs}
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
      <path
        d={expanded ? "M6 4l6 6 6-6M6 20l6-6 6 6" : "M6 9l6-6 6 6M6 15l6 6 6-6"}
      />
    </svg><span>{labels.t(expanded ? "Collapse all" : "Expand all")}</span>
  </button>
{/snippet}

{#snippet zoomButton(direction: "in" | "out", attrs: HTMLButtonAttributes = {})}
  <button
    type="button"
    aria-label={labels.t(direction === "in" ? "Zoom in" : "Zoom out")}
    {...attrs}
  >
    {direction === "in" ? "+" : "−"}
  </button>
{/snippet}

{#snippet reportButton(
  action: "copy" | "dismiss",
  attrs: HTMLButtonAttributes = {},
  live = true,
  title?: string,
)}
  <button
    type="button"
    class={[
      "flex-none",
      live
        ? "control"
        : action === "copy" && "bg-accent text-paper font-semibold",
    ]}
    {...attrs}
  >
    {#if live && action === "copy"}{@html icon("copy")}{/if}{title ??
      labels.t(action === "copy" ? "Copy report" : "Dismiss")}
  </button>
{/snippet}
