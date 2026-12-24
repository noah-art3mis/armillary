<script lang="ts">
  import type { Assertion } from "../domain/events.ts";
  import type { InspectorItem } from "./inspector.ts";
  import type { Translate } from "./panel-search.ts";
  import type { Workbench } from "./workbench.ts";
  import { term, checkLabel } from "./check-target.ts";
  let {
    event,
    t,
    byId,
  }: { event: InspectorItem; t: Translate; byId: Workbench["byId"] } = $props();
</script>

{#snippet fields(item: Assertion)}
  <dl
    class="frame-fields basis-full min-w-0 grid gap-y-1 gap-x-3 grid-cols-[minmax(0,1fr)_minmax(0,2fr)] my-3 font-body text-[14px]/[1.45] font-normal wrap-anywhere"
  >
    {#each Object.entries(item.roles) as [key, value]}
      <dt class="text-muted">{term(key, t)}</dt>
      <dd>{value}</dd>
    {/each}
    {#if item.missing.length}
      <dt class="text-muted">{t("Missing information")}</dt>
      <dd>{item.missing.map((role) => term(role, t)).join(", ")}</dd>
    {/if}
  </dl>
{/snippet}

{#if event.type === "assertion" && event.frame !== undefined}
  <strong class="frame-name basis-full min-w-0">{term(event.frame, t)}</strong>
  {@render fields(event)}
{/if}
{#each event.scopes ?? [] as scope}
  <strong class="frame-name basis-full min-w-0">
    {scope.title} · {term(scope.frame, t)}
  </strong>
  {@render fields(scope)}
{/each}
{#each event.checks ?? [] as check}
  <div class="frame-check">
    <strong>{checkLabel(check, byId, t)}</strong>
    <div>{check.reason}</div>
  </div>
{/each}
{#if event.type === "gap" && event.role}
  <strong class="frame-name basis-full min-w-0">{term(event.role, t)}</strong>
{/if}
{#if event.type === "gap" && event.material}
  <small>{t("Could change the verdict")}</small>
{/if}
