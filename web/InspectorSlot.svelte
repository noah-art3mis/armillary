<script lang="ts">
  import { untrack } from "svelte";
  import Inspector from "./Inspector.svelte";
  import type { InspectorProps } from "./inspector.ts";
  let { initial }: { initial: InspectorProps } = $props();
  let current = $state.raw(untrack(() => initial));
  export function show(next: InspectorProps) {
    current = next;
  }
</script>

{#key current.event.id ?? current.title}<Inspector {...current} />{/key}
