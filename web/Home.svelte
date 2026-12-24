<script lang="ts">
  import Brand from "../ui/Brand.svelte";
  import type { Logo } from "../prototype/chrome.ts";
  let { logo }: { logo: Logo } = $props();
  import Byline from "../ui/Byline.svelte";
  import { labels } from "../ui/labels.svelte.ts";
  import StarTargets from "./StarTargets.svelte";
  import LibraryIcon from "./LibraryIcon.svelte";
  import { onDestroy } from "svelte";
  import {
    homeState,
    funding,
    localCost,
    localReady,
  } from "./home-state.svelte.ts";
  import { models } from "./models.ts";
  import { displayTime, parseTime } from "./time.ts";
  import { icon } from "./icons.ts";
  import { workspace } from "./workspace.svelte.ts";
  import { tagline } from "../ui/identity.ts";
  const t = $derived(homeState.t);
  const draft = homeState.draft;
  const account = $derived(homeState.account);
  const credits = $derived(funding());
  const personal = $derived(
    credits && Object.values(credits).includes("personal"),
  );
  const guestUnavailable = $derived(
    !!account &&
      !account.storageLow &&
      !account.usage.sponsored &&
      !!credits &&
      Object.values(credits).includes("guest"),
  );
  const summary = $derived(
    credits &&
      [
        "OpenRouter · " +
          t(credits.openrouter === "personal" ? "My credits" : "Guest"),
        "Exa · " + t(credits.exa === "personal" ? "My credits" : "Guest"),
      ].join(" / "),
  );
  const allowance = $derived(
    account
      ? t("Free checks left today") +
          " " +
          account.usage.remaining +
          " / " +
          account.dailyCases
      : homeState.localKeys
        ? t(localCost)
        : "",
  );
  let files: HTMLInputElement;
  let picker: HTMLInputElement;
  function pickTime() {
    picker.value = parseTime(draft.time) ?? "";
    if (picker.showPicker) picker.showPicker();
    else picker.click();
  }
  onDestroy(() => homeState.actions?.releaseDraft());
</script>

<p
  id="error"
  class="m-0 px-5 py-2.5 border-b border-accent bg-panel"
  role="alert"
  hidden={!workspace.error}
>
  {workspace.error}
</p>
<section
  id="home"
  class="flex flex-col flex-1 mt-[clamp(40px,12vh,140px)] max-[960px]:mt-[6vh] max-[356px]:w-[96vw] w-[min(860px,92vw)] mx-auto mb-0 wrap-anywhere"
  hidden={!homeState.visible}
>
  <div
    id="mesh"
    class="absolute inset-0 size-full -z-1 pointer-events-none"
    aria-hidden="true"
  ></div>
  <canvas
    class="sky absolute inset-0 size-full -z-1 pointer-events-none"
    aria-hidden="true"
  ></canvas>
  <div
    id="home-brand"
    class="grid justify-items-center text-center gap-2 mb-[clamp(32px,6vh,64px)]"
  >
    {#if homeState.visible}<Brand home {logo} />{/if}
    <p class="tagline">{tagline}</p>
  </div>
  <h2 class="text-[clamp(21px,4vw,32px)] text-center mb-5">
    {labels.t("What would you like to check?")}
  </h2>
  <form
    id="submit-case"
    onsubmit={(event) => {
      event.preventDefault();
      void homeState.actions?.submit();
    }}
    class="relative z-1 rounded-xl border border-line bg-panel overflow-hidden"
  >
    <textarea
      aria-label={labels.t("Claim or public URL")}
      id="claim"
      class="text-[18px] block w-full resize-none p-3.5 rounded-md bg-paper"
      placeholder={labels.t(
        "Paste a message, ask a question or add a public link.",
      )}
      bind:value={draft.claim}
      oninput={() => (draft.sample = undefined)}
      onpaste={(event) => {
        if (event.clipboardData?.files.length)
          homeState.actions?.attach(event.clipboardData.files);
      }}
      onkeydown={(event) => {
        if (
          event.key !== "Enter" ||
          event.shiftKey ||
          event.isComposing ||
          event.defaultPrevented
        )
          return;
        event.preventDefault();
        if (!event.repeat) void homeState.actions?.submit();
      }}
      rows="4"></textarea>

    <small
      id="sample-id"
      class="mx-3.5 text-muted"
      hidden={!draft.sample}
      data-id={draft.sample?.id}
      data-date={draft.sample?.date ?? ""}
      data-cutoff={draft.sample?.endPublishedDate ?? ""}
    >
      {#if draft.sample}
        {draft.sample.id}{draft.sample.endPublishedDate
          ? " · Exa · " +
            t("Published before") +
            " " +
            displayTime(draft.sample.endPublishedDate)
          : " · " + t("No date cutoff")}
      {/if}
    </small>
    <div
      id="uploads"
      class="[&_button]:mx-[5px] [&_img]:w-16 [&_img]:h-[50px] [&_img]:object-contain text-muted text-sm mt-2 empty:hidden"
    >
      {#each draft.attachments as attachment (attachment)}
        <button
          type="button"
          onclick={() => homeState.actions?.deleteAttachment(attachment)}
        >
          {#if attachment.preview}<img alt="" src={attachment.preview} />{/if}
          {attachment.file.name} ×
        </button>
      {/each}
    </div>
    <div
      class="row grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-2 p-3 [&_svg]:flex-none"
    >
      <input
        type="file"
        bind:this={files}
        onchange={() => {
          homeState.actions?.attach(files.files);
          files.value = "";
        }}
        id="files"
        hidden
        multiple
        accept="image/*,.pdf,.txt,.md"
      />
      <button
        class="control w-fit justify-self-start"
        type="button"
        id="attach"
        onclick={() => files.click()}
      >
        {@html icon("attach")}<span class="max-[480px]:sr-only">
          {labels.t("Add files")}
        </span>
      </button>
      <button
        class="control w-fit justify-self-start"
        type="button"
        id="context-toggle"
        onclick={() => (draft.contextOpen = !draft.contextOpen)}
        aria-expanded={draft.contextOpen}
        aria-controls="context"
      >
        {@html icon("time")}
        <span class="max-[480px]:sr-only">{labels.t("Time and place")}</span>
      </button>
      <div
        id="context"
        class="col-span-full order-2 flex flex-wrap gap-2 p-0 text-muted"
        hidden={!draft.contextOpen}
      >
        <div
          class="time-field relative grid flex-1 m-0 gap-1 grid-cols-[minmax(0,1fr)_auto] min-w-[min(240px,100%)]"
        >
          <label for="source-date" class="col-span-full m-0">
            {labels.t("Time")}
          </label><input
            class="control"
            id="source-date"
            placeholder={labels.t("DD/MM/YYYY HH:mm")}
            autocomplete="off"
            bind:value={draft.time}
            onchange={() => {
              const time = parseTime(draft.time);
              if (time) draft.time = displayTime(time);
            }}
          /><input
            class="control absolute bottom-0 right-0 opacity-0 pointer-events-none size-px p-0 border-0"
            id="date-picker"
            bind:this={picker}
            oninput={() => (draft.time = displayTime(picker.value))}
            type="datetime-local"
            aria-label={labels.t("Choose date and time")}
            tabindex="-1"
          /><button
            class="control"
            type="button"
            id="pick-time"
            onclick={pickTime}
            aria-label={labels.t("Choose date and time")}
          >
            {@html icon("calendar")}
          </button>
        </div>
        <label class="grid gap-1 flex-1 m-0 min-w-[min(240px,100%)]">
          {labels.t("Place")}
          <input class="control" id="source-place" bind:value={draft.place} />
        </label>
      </div>
      <button
        class="control primary ml-auto w-fit justify-self-end"
        id="begin"
        type="submit"
        disabled={homeState.submitting}
        data-available={homeState.configured
          ? String(
              homeState.localKeys
                ? localReady()
                : !!$models.selected?.provider.available,
            )
          : undefined}
      >
        {@html icon("instruction")}{labels.t("Submit")}
      </button>
    </div>
  </form>
  <div
    id="home-actions"
    class="relative z-1 flex flex-wrap justify-center gap-2 mt-3"
  >
    <button
      id="funding-button"
      title={summary}
      onclick={() => homeState.actions?.showSettings()}
      type="button"
      class="control compact"
      aria-haspopup="dialog"
      aria-controls="settings"
    >
      {@html icon("settings")}
      {labels.t("Settings")}
    </button><button
      class="control compact"
      id="home-library"
      onclick={() => homeState.actions?.showLibrary()}
      aria-haspopup="dialog"
      aria-controls="saved"
      type="button"
    >
      <LibraryIcon />
      {labels.t("Saved investigations")}
    </button>
    <button
      hidden={!account?.accounts && !account?.email}
      id="account-action"
      onclick={() => homeState.actions?.showSettings(true)}
      type="button"
      class="control compact"
      aria-haspopup="dialog"
    >
      {t(account?.email ? "Account" : "Sign in")}
    </button>
  </div>

  <section
    id="beta"
    class="text-center text-[14px]/[1.45] text-muted"
    hidden={!account}
  >
    <p id="funding-summary" class="mt-2" hidden={!personal}>{summary}</p>
    <section id="guest-options" hidden={!guestUnavailable}>
      <p>{labels.t("Guest credits are unavailable.")}</p>
      <button
        class="control compact mt-2"
        id="use-keys"
        onclick={() => homeState.actions?.showSettings()}
      >
        {@html icon("settings")}{labels.t("Use my keys")}
      </button>
    </section>
    <p
      id="low-storage"
      class="mt-2 text-accent"
      role="status"
      hidden={!account?.storageLow}
    >
      {labels.t(
        "Storage is nearly full. New work is paused. You can still export or delete cases.",
      )}
    </p>
  </section>
  <footer
    id="home-footer"
    class="relative z-1 mt-auto py-5 flex flex-wrap items-center justify-center gap-3 text-[13px]/[1.45] text-muted"
  >
    <p
      id="usage-line"
      class={[
        "m-0 text-center",
        homeState.localKeys !== undefined
          ? "basis-full text-balance"
          : "min-[720px]:mr-auto",
      ]}
      hidden={!account && homeState.localKeys === undefined}
    >
      <span id="allowance">{allowance}</span>
    </p>
    <nav
      class={[
        "flex flex-wrap w-full min-[720px]:w-auto items-center gap-4 text-[15px] justify-between *:text-accent *:no-underline *:bg-transparent *:[font:inherit] [&>*:is(:hover,:focus-visible)]:underline [&>*:is(:hover,:focus-visible)]:underline-offset-[0.2em]",
        !account && "max-[720px]:justify-center",
      ]}
    >
      <Byline /><a
        href="https://github.com/noah-art3mis/armillary"
        target="_blank"
        rel="noreferrer"
      >
        GitHub
      </a>
      <button
        class="text-action"
        id="open-privacy"
        hidden={!account && homeState.localKeys === undefined}
        onclick={() =>
          (
            document.getElementById("privacy") as HTMLDialogElement | null
          )?.showModal()}
        type="button"
        aria-haspopup="dialog"
      >
        {labels.t("Privacy")}
      </button>
    </nav>
  </footer>
  <StarTargets />
</section>
