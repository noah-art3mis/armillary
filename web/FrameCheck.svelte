<script lang="ts">
  import { checkLabel } from "./check-target.ts";
  import type { Check } from "../domain/events.ts";
  import type { Workbench } from "./workbench.ts";
  import type { Translate } from "./panel-search.ts";
  let {
    check,
    byId,
    t,
  }: { check: Check; byId: Workbench["byId"]; t: Translate } = $props();
</script>

<div
  class="frame-check basis-full min-w-0 ps-(--space-3) border-s border-s-line my-2 font-body text-[14px]/[1.4] font-normal"
>
  <strong class="text-muted font-medium">{checkLabel(check, byId, t)}</strong>
  <div>{check.reason}</div>
</div>
