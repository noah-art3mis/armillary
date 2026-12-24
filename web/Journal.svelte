<script lang="ts">
  import EventChip from "./EventChip.svelte";
  const quoted = /^(?:“[^]*”|"[^]*"|«[^]*»|‘[^]*’)$/;
  import { journal, logText, type LogState, type Entry } from "./journal.ts";
  import type { LogOptions } from "./journal-view.ts";
  import { assessment } from "../projections/assessment.ts";
  import { classification, finalNote } from "./report-content.ts";
  import { isObservation } from "../domain/premises.ts";
  import { investigatorUpdate } from "../domain/conversation.ts";
  import { english } from "./language.ts";
  import { eventTitle } from "./events.ts";
  import { displayTime } from "./time.ts";
  import { failureText } from "./transport.ts";
  import { annotateAnswer } from "./answer-links.ts";
  import { reportBody } from "./report-markdown.ts";
  import Excerpt from "./Excerpt.svelte";

  let {
    state,
    options,
    replaying = false,
    reading,
  }: {
    state: LogState;
    options: LogOptions;
    replaying?: boolean;
    reading?: Set<string>;
  } = $props();
  const { chip, citation, openReport, t = english } = $derived(options);
  const view = $derived(options.view ?? assessment(state.events));
  const { conversation, verdict, investigation } = $derived(view);
  const answer = $derived(finalNote({ ...state, events: investigation }));

  function references({ event: e, sources }: Entry) {
    const ids = new Set([...(e.links ?? []), ...sources.map((s) => s.id)]);
    if (
      e.parent &&
      ["message", "correction", "instruction", "stop", "observation"].includes(
        e.type,
      )
    )
      ids.add(e.parent);
    for (const ref of e.references ?? []) ids.add(ref.id);
    if (e.type === "passage" && e.parent) ids.delete(e.parent);
    return [...ids].filter((id) => !conversation.has(id));
  }
  function prose(text: string, markdown: boolean) {
    return (host: HTMLElement) => {
      if (markdown) host.replaceChildren(...reportBody(text).childNodes);
      else host.textContent = text;
      if (citation) annotateAnswer(host, state.events, citation);
    };
  }
  const entries = $derived(journal(state.events, view));
</script>

{#each entries as entry, i (entry.errors ? "errors" : "event:" + entry.event.id)}
  {const { event: e, errors, leads } = $derived(entry)}
  {const { role, text } = $derived(logText(e, t))}
  {const chat = $derived(conversation.has(e.id))}
  {const reply = $derived(
    chat &&
      ((e.type === "note" && conversation.has(e.parent)) ||
        e.type === "report"),
  )}
  {const update = $derived(investigatorUpdate(e) && e.detail)}
  {const title = $derived(chip(e.id))}
  {const status = $derived(
    e.status === "complete"
      ? null
      : e.status === "pending"
        ? "In progress"
        : e.status,
  )}
  {const kind = $derived(
    reply
      ? t("Answer")
      : errors
        ? t("Update")
        : e.type === "report" && e !== verdict
          ? t("Previous verdict")
          : role,
  )}
  {const refs = $derived(references(entry))}
  <article
    class="entry journal-item"
    aria-current={replaying && i === entries.length - 1 ? "step" : undefined}
    data-event={errors ? undefined : e.id}
    data-verdict={e === verdict ? classification(e) : undefined}
  >
    <small>
      {["#" + title.code, kind, status && t(status)]
        .filter(Boolean)
        .join(" · ")}
    </small>
    {#if errors}
      <Excerpt {t} {reading} id={e.id + "-detail"}>
        <p class={{ excerpt: !!reading }}>
          {t(
            "Some actions failed. The investigator kept the evidence collected so far.",
          )}
        </p>
      </Excerpt>
      <details data-disclosure="errors">
        <summary class="cursor-pointer text-accent [details[open]_&]:mb-2">
          {t("View errors")}
        </summary>
        {#each errors as error}
          <div data-event={error.id}>
            <small>#{chip(error.id).code} · {t("Tool error")}</small>
            <p>{eventTitle(error, t)}</p>
            <p>{error.detail}</p>
          </div>
        {/each}
      </details>
    {:else}
      {#snippet citations()}
        {#if refs.length}<span class="flex flex-wrap self-center gap-1">
            {#each refs as id}<EventChip item={chip(id)} citation />{/each}
          </span>{/if}
      {/snippet}
      {#if !chat && e !== answer}
        {#if update}
          <Excerpt {t} {reading} id={e.id + "-detail"}>
            <p class={{ excerpt: !!reading }}>{update}</p>
          </Excerpt>
        {:else}
          <Excerpt {t} {reading} id={e.id + "-title"}>
            <EventChip excerpt={!!reading} item={title} {text} />
          </Excerpt>
          {@render citations()}
        {/if}
      {/if}
      {#if chat && (e.type === "note" || e.type === "report")}
        <Excerpt {t} {reading} id={e.id + "-detail"}>
          <div
            class={["report-body", { excerpt: !!reading }]}
            {@attach prose(e.detail || text, true)}
          ></div>
        </Excerpt>
      {:else if chat}
        <Excerpt {t} {reading} id={e.id + "-detail"}>
          <p class={{ excerpt: !!reading }}>{update || text}</p>
        </Excerpt>
      {:else if e === answer || e === verdict}
        <button
          class="report-link control compact primary justify-self-start"
          type="button"
          onclick={openReport}
        >
          {verdict ? t("Open report") : t("Open provisional report")}
        </button>
      {:else if e.query || e.type === "search"}
        {const excluded = $derived(
          e.excludedByDate && t("Excluded by date") + " · " + e.excludedByDate,
        )}
        {const detail = $derived(
          e.status === "complete" || e.status === "failed" ? e.detail : "",
        )}
        {const description = $derived(
          [e.query, excluded, detail].filter(Boolean).join("\n"),
        )}
        {#if description}<Excerpt {t} {reading} id={e.id + "-detail"}>
            <p class={{ excerpt: !!reading }}>{description}</p>
          </Excerpt>{/if}
      {:else if isObservation(e)}
        {const quote = $derived(e.quote.trim())}
        <Excerpt {t} {reading} id={e.id + "-detail"}>
          <blockquote
            class={[
              "ps-0 my-0 font-body text-[13px]/[1.4] italic font-normal tracking-[normal]",
              { excerpt: !!reading },
            ]}
          >
            {quoted.test(quote) ? quote : "“" + quote + "”"}
          </blockquote>
        </Excerpt>
      {:else if !update && e.type !== "source" && e.detail && e.detail !== e.title && e.detail !== e.url}
        <Excerpt {t} {reading} id={e.id + "-detail"}>
          {#if e.type === "finding"}<p
              class={{ excerpt: !!reading }}
              {@attach prose(e.detail, false)}
            ></p>{:else}<p class={{ excerpt: !!reading }}>{e.detail}</p>{/if}
        </Excerpt>
      {/if}
      {#if e.dateWarning}<small>{t(e.dateWarning)}</small>{/if}
      {#if chat || e === answer || update}{@render citations()}{/if}
      {#if leads.length}
        <details data-disclosure={"leads:" + e.id}>
          <summary class="cursor-pointer text-accent [details[open]_&]:mb-2">
            {t("Links from this source")}
          </summary>
          {#each leads as lead}<div>
              <EventChip item={chip(lead.id)} />
            </div>{/each}
        </details>
      {/if}
    {/if}
  </article>
{/each}
{#each state.failures ?? [] as failure}
  <article class="journal-item entry" data-event={failure.incidentId}>
    <small>{displayTime(failure.at)}</small>
    <Excerpt {t} {reading} id={failure.incidentId + "-detail"}>
      <p class={{ excerpt: !!reading }}>{failureText(failure, t)}</p>
    </Excerpt>
    <code
      class="wrap-anywhere text-muted font-mono text-[12px]/[1.4] font-normal"
    >
      {failure.incidentId}
    </code>
  </article>
{/each}
