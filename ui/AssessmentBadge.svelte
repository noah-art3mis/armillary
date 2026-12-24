<script lang="ts">
  let {
    value,
    label,
    card = false,
  }: { value: string; label?: string; card?: boolean } = $props();
</script>

<span
  data-assessment={card ? undefined : value}
  class={[
    "assessment text-[var(--assessment)] font-mono leading-[1.4] font-semibold border border-current py-0.5 px-1.5 rounded-sm",
    card
      ? "justify-self-end wrap-anywhere text-[10px]"
      : "inline-block text-[11px]",
  ]}
>
  {label ?? value}
</span>
