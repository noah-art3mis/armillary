<script lang="ts">
  import { icon } from "./icons.ts";
  import { workspace } from "./workspace.svelte.ts";
  import { tagline } from "../ui/identity.ts";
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
  class="flex flex-col flex-1 w-[min(860px,92vw)] mx-auto mb-0 wrap-anywhere"
  hidden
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
    <span
      class="beta-label absolute left-[calc(100%+var(--space-2))] bottom-[calc(var(--wordmark-size)*0.7)] font-mono text-[11px]/[1.4] font-medium tracking-[0.07em] uppercase py-0.5 px-[7px] border rounded-(--radius-control) text-accent wrap-normal"
    >
      Beta
    </span>
    <p class="tagline">{tagline}</p>
  </div>
  <h2 class="text-[clamp(21px,4vw,32px)] text-center mb-5">
    What would you like to check?
  </h2>
  <form
    id="submit-case"
    class="relative z-1 rounded-xl border border-line bg-panel overflow-hidden"
  >
    <textarea
      aria-label="Claim or public URL"
      id="claim"
      class="text-[18px]"
      placeholder="Paste a message, ask a question or add a public link."
      rows="4"></textarea>

    <small id="sample-id" class="mx-3.5 text-muted" hidden></small>
    <div
      id="uploads"
      class="[&_button]:mx-[5px] [&_img]:w-16 [&_img]:h-[50px] [&_img]:object-contain text-muted text-sm mt-2 empty:hidden"
    ></div>
    <div class="row">
      <input
        type="file"
        id="files"
        hidden
        multiple
        accept="image/*,.pdf,.txt,.md"
      />
      <button class="control" type="button" id="attach">
        {@html icon("attach")}<span>Add files</span>
      </button>
      <button
        class="control"
        type="button"
        id="context-toggle"
        aria-expanded="false"
        aria-controls="context"
      >
        {@html icon("time")}
        <span>Time and place</span>
      </button>
      <div id="context" class="py-2 px-3.5 text-muted" hidden>
        <div class="time-field">
          <label for="source-date">Time</label><input
            class="control"
            id="source-date"
            placeholder="DD/MM/YYYY HH:mm"
            autocomplete="off"
          /><input
            class="control"
            id="date-picker"
            type="datetime-local"
            aria-label="Choose date and time"
            tabindex="-1"
          /><button
            class="control"
            type="button"
            id="pick-time"
            aria-label="Choose date and time"
          >
            {@html icon("calendar")}
          </button>
        </div>
        <label>Place <input class="control" id="source-place" /></label>
      </div>
      <button class="control primary ml-auto" id="begin" type="submit">
        {@html icon("instruction")}Submit
      </button>
    </div>
  </form>
  <div
    id="home-actions"
    class="relative z-1 flex flex-wrap justify-center gap-2 mt-3"
  >
    <button
      id="funding-button"
      type="button"
      class="control compact"
      aria-haspopup="dialog"
      aria-controls="settings"
    >
      {@html icon("settings")}
      Settings
    </button><button
      class="control compact"
      id="home-library"
      aria-haspopup="dialog"
      aria-controls="saved"
      type="button"
    >
      Saved investigations
    </button><!-- svelte-ignore a11y_consider_explicit_label (label supplied by the controller before display) -->
    <button
      hidden
      id="account-action"
      type="button"
      class="control compact"
      aria-haspopup="dialog"
    ></button>
  </div>

  <section id="beta" class="text-center text-[14px]/[1.45] text-muted" hidden>
    <p id="funding-summary" class="mt-2" hidden></p>
    <section id="guest-options" hidden>
      <p>Guest credits are unavailable.</p>
      <button class="control compact mt-2" id="use-keys">
        {@html icon("settings")}Use my keys
      </button>
    </section>
    <p id="low-storage" class="mt-2 text-accent" role="status" hidden>
      Storage is nearly full. New work is paused. You can still export or delete
      cases.
    </p>
  </section>
  <footer
    id="home-footer"
    class="relative z-1 mt-auto py-5 flex flex-wrap items-center justify-center gap-3 text-[13px]/[1.45] text-muted"
  >
    <p id="usage-line" class="m-0 text-center min-[720px]:mr-auto">
      <span id="allowance"></span>
    </p>
    <nav
      class="flex flex-wrap w-full min-[720px]:w-auto items-center gap-4 text-[15px]"
    >
      <a
        href="https://github.com/noah-art3mis/armillary"
        target="_blank"
        rel="noreferrer"
      >
        GitHub
      </a>
      <button
        class="text-action"
        id="open-privacy"
        type="button"
        aria-haspopup="dialog"
      >
        Privacy
      </button>
    </nav>
  </footer>
  <div id="star-targets"></div>
  <div id="star-tip" popover="manual" role="dialog" aria-labelledby="star-name">
    <div class="star-heading">
      <strong id="star-name"></strong><small></small>
      <span class="star-figure"></span><span class="star-bayer"></span>
    </div>
    <p class="star-fact"></p>
    <dl></dl>
    <div class="spectrum" aria-hidden="true"></div>
    <nav aria-label="Sources"></nav>
  </div>
</section>
