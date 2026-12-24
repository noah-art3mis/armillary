<script lang="ts">
  import Dialog from "../ui/Report.svelte";
  import Report from "./Report.svelte";
  import { workspace } from "./workspace.svelte.ts";
  import {
    classification,
    reportModel,
    coverageRows,
  } from "./report-content.ts";
  const data = $derived(workspace.view);
  const result = $derived(workspace.snapshot);
  const t = $derived(workspace.t);
  const model = $derived(data && result && reportModel(data, t, result));
  const later = $derived.by(() => {
    if (!data || !result) return [];
    const included = new Set(result.investigation);
    return coverageRows(
      data.events.filter((e) => !included.has(e)),
      t,
    );
  });
  import { reportText } from "./report-text.ts";
  import type { Snippet } from "svelte";
  import { panels } from "./panels.svelte.ts";
  import { hidePreview } from "../prototype/preview.ts";
  let { reference }: { reference: Snippet } = $props();
  let dialog: Dialog;
  function close() {
    const reset = panels.inReport;
    hidePreview();
    panels.closeReport();
    if (reset && workspace.view) workspace.clearSelection();
  }
  function cancel(event: Event) {
    if (!panels.inReport) return;
    event.preventDefault();
    workspace.dismiss();
  }
  export function open() {
    panels.reportOpen = true;
    dialog.open();
  }
</script>

<Dialog
  bind:this={dialog}
  {reference}
  onclose={close}
  oncancel={cancel}
  onunmount={() => panels.closeReport()}
  copyText={() => (data && result ? reportText(data, t, result) : "")}
  live
  title={model?.conclusion || data?.title}
  verdict={classification(result?.verdict)}
>
  {#snippet content()}
    {#if data && result && model && workspace.journal && workspace.billing}
      {#key data.id}
        <Report
          state={{ ...data, events: result.investigation }}
          {result}
          {model}
          {later}
          chip={workspace.journal.chip}
          citation={workspace.journal.citation}
          {t}
          billing={workspace.billing}
          loadReference={workspace.comparison}
        />
      {/key}
    {/if}
  {/snippet}
</Dialog>
