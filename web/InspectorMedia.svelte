<script lang="ts">
  import type { Translate } from "./panel-search.ts";
  import type { InspectorItem } from "./inspector.ts";
  import type { mediaFor } from "./media.ts";

  let {
    media,
    event,
    t,
    correct,
  }: {
    media: NonNullable<ReturnType<typeof mediaFor>>;
    event: InspectorItem;
    t: Translate;
    correct?: (text: string) => void;
  } = $props();
  let failed = $state(false);
</script>

<section
  class="media-inspector basis-full min-w-0 wrap-anywhere my-4 [&_p]:whitespace-pre-wrap [&_p]:mt-1 [&_p]:mb-3"
>
  {#if media.kind === "passage"}
    <strong>{event.locator ?? ""}</strong>
    <p>{media.context.before}<mark>{event.quote}</mark>{media.context.after}</p>
  {:else if media.kind === "pdf"}
    {#each media.pages as text, i}
      <details class="border-t border-line py-[0.65rem]">
        <summary class="cursor-pointer text-accent">
          {t("Page")}
          {i + 1}
        </summary>
        <p>{text || t("No extracted text.")}</p>
      </details>
    {/each}
  {:else}
    {#if media.image}
      {#if failed}
        <p>{t("Saved image unavailable.")}</p>
      {:else}
        <img
          class="max-w-full max-h-[50dvh] object-contain m-auto"
          alt={event.title || t("Saved image")}
          src={media.image}
          onerror={() => (failed = true)}
        />
      {/if}
    {/if}
    {#each event.regions ?? [] as region}
      <details class="border-t border-line py-[0.65rem]" open>
        <summary class="cursor-pointer text-accent">{region.location}</summary>
        <dl>
          {#each [["Transcription", region.text], ["Observation", region.description], ["Uncertainty", region.uncertainty]] as [label, value]}
            {#if value}<dt
                class="font-mono text-[0.8125rem]/[normal] text-muted mt-[0.7rem]"
              >
                {t(label)}
              </dt>
              <dd class="whitespace-pre-wrap mt-1 mb-3">{value}</dd>{/if}
          {/each}
        </dl>
        {#if correct}
          <button
            type="button"
            class="control compact"
            onclick={() =>
              correct?.(t("In the image") + " (" + region.location + "), ")}
          >
            {t("Correct this reading")}
          </button>
        {/if}
      </details>
    {/each}
    {#if !event.regions?.length && event.detail}<p>{event.detail}</p>{/if}
  {/if}
</section>
