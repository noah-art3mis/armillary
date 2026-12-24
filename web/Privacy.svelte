<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import { homeState } from "./home-state.svelte.ts";
  let privacyDialog: HTMLDialogElement;
  const account = $derived(homeState.account);
  const t = $derived(homeState.t);
  const local = $derived(homeState.localKeys !== undefined);
  export function open() {
    privacyDialog.showModal();
  }
</script>

<dialog
  id="privacy"
  bind:this={privacyDialog}
  class="m-auto w-[min(440px,94vw)] rounded-xl border border-line bg-panel p-6 text-ink backdrop:bg-[#0007] [&_p]:mt-3 [&_p]:font-body [&_p]:text-[14px]/[1.45]"
  aria-labelledby="privacy-title"
>
  <h3 id="privacy-title" class="pr-6">{labels.t("Privacy")}</h3>
  <button
    id="close-privacy"
    class="close"
    aria-label={labels.t("Close privacy notice")}
    onclick={() => privacyDialog.close()}
  ></button>
  <div id="local-privacy" hidden={!local}>
    <p>
      {labels.t(
        "Your keys, cases and uploads are stored unencrypted on this computer. Anyone with access to the library can read them.",
      )}
    </p>
    <p>
      {labels.t(
        "Verifying your OpenRouter key checks your account without running a model. Verifying your Exa key runs a search that may cost money.",
      )}
    </p>
  </div>
  <div id="guest-privacy" hidden={!account}>
    <p>
      {labels.t(
        "When you browse benchmark cases or compare a report, your browser downloads FACTCK.BR from GitHub and other datasets from Hugging Face. The host you download from sees your IP address. Your browser filters cases locally.",
      )}
    </p>
    <p>
      {labels.t(
        "We use a cookie for access and a daily hash of your IP address to limit guest use. Saved provider keys are encrypted on the server.",
      )}
    </p>
    <p>
      {labels.t(
        "The server stores your cases, uploads and captured pages. Service operators can access them. After 30 days of inactivity, Armillary deletes your guest investigations, uploads and saved keys. Data saved to an account is unaffected.",
      )}
    </p>
  </div>
  <p>
    {labels.t(
      "Live checks can send your text, files and evidence to OpenRouter and its model providers, and searches and URLs to Exa. Avoid sensitive material.",
    )}
  </p>
</dialog>
