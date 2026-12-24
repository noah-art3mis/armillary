<script lang="ts">
  let { editBudget }: { editBudget: () => void } = $props();
  import { workspace } from "./workspace.svelte.ts";
  import { icon } from "./icons.ts";
  const done = $derived(workspace.view?.status === "done");
  const replaying = $derived(!!workspace.playback);
  const playLabel = $derived(workspace.t(workspace.playing ? "Pause" : "Play"));
  let status: HTMLDivElement;
  let heading: HTMLDivElement;
  // The same live region announces progress in the toolbar and the final verdict beside the claim.
  $effect(() => {
    const host = done ? document.getElementById("case-summary") : heading;
    if (host && status.parentElement !== host) host.prepend(status);
  });
  let run = $state<HTMLButtonElement>();
</script>

<div
  class="toolbar"
  hidden={!workspace.view}
  id="case-status"
  data-replaying={replaying || undefined}
>
  <div class="case-heading" bind:this={heading}>
    <div
      bind:this={status}
      id="status"
      role="status"
      class="case"
      data-verdict={workspace.verdict}
      data-running={(workspace.view?.status === "running" && !workspace.lost) ||
        undefined}
      data-paused={workspace.view?.status === "paused" || undefined}
    >
      {#if done}
        <strong>{workspace.label}</strong>
      {:else}
        <span>{workspace.label}</span>
      {/if}
      {#if workspace.view?.readOnly && !replaying}
        <small>{workspace.t("Read-only archive")}</small>
      {/if}
    </div>
  </div>
  <div popover="manual" id="cost-details" role="tooltip">
    {#if workspace.billing}
      {#each [workspace.billing.config, workspace.billing.charges] as rows}
        <dl>
          {#each rows as [name, value]}<dt>{name}</dt>
            <dd>{value}</dd>{/each}
        </dl>
      {/each}
      {#each workspace.billing.notes as note}<small>{note}</small>{/each}
    {/if}
  </div>
  <button
    class="control compact"
    id="change-budget"
    onclick={editBudget}
    hidden={!workspace.actions?.budget}
  >
    {workspace.t("Budget")}
  </button>
  <button
    class="control compact"
    id="run"
    disabled={!!run && workspace.pending.has(run)}
    bind:this={run}
    onclick={(event) => workspace.onRun(event.currentTarget)}
    hidden={!workspace.actions?.run}
  >
    {workspace.actions?.run ? workspace.t(workspace.actions.run) : ""}
  </button>
  {#if workspace.playback}
    <input
      id="position"
      type="range"
      min="0"
      max={workspace.playback.length - 1}
      value={workspace.step}
      aria-label={workspace.t("Replay step")}
      oninput={(event) => workspace.seek(event.currentTarget.valueAsNumber)}
    />
    <label id="speed-field" class="select-field">
      <select
        aria-label={workspace.t("Replay speed")}
        id="speed"
        class="control compact"
        value={workspace.speed}
        onchange={(event) =>
          workspace.setSpeed(Number(event.currentTarget.value))}
      >
        {#each [1, 2, 4, 8, 16] as speed}
          <option value={speed}>{speed}×</option>
        {/each}
      </select>
    </label>
    <button
      class="control compact"
      id="play"
      title={playLabel}
      aria-label={playLabel}
      onclick={() => workspace.toggle()}
    >
      {@html icon(workspace.playing ? "pause" : "play")}
    </button>
    <button
      class="control compact"
      id="end"
      title={workspace.t("End replay")}
      aria-label={workspace.t("End replay")}
      onclick={() => workspace.end()}
    >
      {@html icon("end")}
    </button>
  {/if}
</div>
