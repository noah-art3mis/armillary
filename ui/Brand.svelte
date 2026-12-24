<script lang="ts">
  import original from "../prototype/assets/original.svg?raw";
  import horizon from "../prototype/assets/horizon.svg?raw";
  import type { Logo } from "../prototype/chrome.ts";
  let {
    home = false,
    replay = false,
    logo,
  }: { home?: boolean; replay?: boolean; logo: Logo } = $props();
</script>

<h1
  class={[
    replay && "max-[959px]:text-[0px]",
    home &&
      "relative text-(length:--wordmark-size) [--wordmark-size:clamp(40px,7vw,64px)] [&_svg]:size-[1.15em]",
  ]}
>
  <a
    href="#start"
    class={[
      "flex items-center gap-2",
      home && "flex-col text-inherit no-underline hover:text-accent",
    ]}
  >
    <span id="symbol" class={[replay && "max-[760px]:[&_svg]:w-[23px]"]}>
      {@html logo === "Original" ? original : horizon}
    </span>Armillary
  </a>
  {#if home}
    <span
      class="beta-label inline-flex border-[color-mix(in_srgb,_var(--a)_38%,_transparent)] bg-[color-mix(in_srgb,_var(--a)_8%,_var(--paper))] absolute left-[calc(100%+var(--space-2))] bottom-[calc(var(--wordmark-size)*0.7)] font-mono text-[11px]/[1.4] font-medium tracking-[0.07em] uppercase py-0.5 px-[7px] border rounded-(--radius-control) text-accent wrap-normal"
    >
      Beta
    </span>{/if}
</h1>
