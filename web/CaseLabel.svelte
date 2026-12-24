<script lang="ts">
  import { workspace } from "./workspace.svelte.ts";
  let { node = $bindable() }: { node?: HTMLDivElement } = $props();
  const done = $derived(workspace.view?.status === "done");
  const running = $derived(
    workspace.view?.status === "running" && !workspace.lost,
  );
  const paused = $derived(workspace.view?.status === "paused");
  const active = $derived(running || paused);
  const replaying = $derived(!!workspace.playback);
</script>

<div
  bind:this={node}
  id="status"
  role="status"
  class={[
    "case flex flex-wrap items-center border-0 min-w-0 max-w-full wrap-anywhere gap-x-2 gap-y-0.5 font-mono text-[13px]/[normal] font-normal",
    done
      ? "flex-none bg-transparent"
      : "flex-1 justify-center max-[761px]:flex-auto",
    !done && !active && "bg-panel",
    active &&
      "justify-self-center rounded-(--radius-control) py-(--space-1) px-(--space-3) bg-[color-mix(in_srgb,currentColor_9%,var(--panel))]",
    running &&
      "text-accent before:size-[1em] before:rounded-full before:border-2 before:border-[color-mix(in_srgb,var(--a)_23%,transparent)] before:border-t-accent before:border-r-accent motion-safe:before:animate-[investigating_1s_linear_infinite]",
    paused &&
      "text-[#ffce77] before:w-[0.6em] before:h-[0.85em] before:border-x-[3px] before:border-current",
    replaying &&
      !done &&
      "max-[960px]:whitespace-nowrap max-[960px]:flex-none!",
  ]}
  data-verdict={workspace.verdict}
  data-running={running || undefined}
  data-paused={paused || undefined}
>
  {#if done}
    <strong
      class="text-[color:var(--verdict,var(--ink))] font-display text-[clamp(21px,2.5vw,32px)] leading-none font-semibold tracking-[-0.03em] max-[761px]:wrap-anywhere"
    >
      {workspace.label}
    </strong>
  {:else}
    <span
      class={[
        "font-body",
        active
          ? "text-[15px]/[1.5] font-semibold first-letter:uppercase"
          : "text-[14px]/[1.3] font-medium max-[960px]:text-[12px]",
      ]}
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
