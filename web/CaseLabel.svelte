<script lang="ts">
  import { workspace } from "./workspace.svelte.ts";
  let { node = $bindable() }: { node?: HTMLDivElement } = $props();
  const done = $derived(workspace.view?.status === "done");
  const replaying = $derived(!!workspace.playback);
</script>

<div
  bind:this={node}
  id="status"
  role="status"
  class={[
    "case group/status flex flex-wrap items-center border-0 min-w-0 max-w-full wrap-anywhere gap-x-2 gap-y-0.5 font-mono text-[13px]/[normal] font-normal",
    done
      ? "flex-none bg-transparent"
      : "flex-1 justify-center max-[761px]:flex-auto bg-panel [&:is([data-running],[data-paused])]:bg-[color-mix(in_srgb,currentColor_9%,var(--panel))]",
    replaying &&
      !done &&
      "max-[960px]:whitespace-nowrap max-[960px]:flex-none!",
  ]}
  data-verdict={workspace.verdict}
  data-running={(workspace.view?.status === "running" && !workspace.lost) ||
    undefined}
  data-paused={workspace.view?.status === "paused" || undefined}
>
  {#if done}
    <strong
      class="text-[color:var(--verdict,var(--ink))] font-display text-[clamp(21px,2.5vw,32px)] leading-none font-semibold tracking-[-0.03em] max-[761px]:wrap-anywhere"
    >
      {workspace.label}
    </strong>
  {:else}
    <span
      class="font-body text-[14px]/[1.3] font-medium max-[960px]:text-[12px] group-[:is([data-running],[data-paused])]/status:text-[15px]/[1.5] group-[:is([data-running],[data-paused])]/status:font-semibold group-[:is([data-running],[data-paused])]/status:first-letter:uppercase"
    >
      {workspace.label}
    </span>
  {/if}
  {#if workspace.view?.readOnly && !replaying}
    <small class="font-mono text-[12px]/[1.3] font-normal text-muted">
      {workspace.t("Read-only archive")}
    </small>
  {/if}
</div>
