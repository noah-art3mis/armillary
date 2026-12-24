<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import { homeState } from "./home-state.svelte.ts";
  let email = $state("");
  const account = $derived(homeState.account);
  const t = $derived(homeState.t);
  const local = $derived(homeState.localKeys !== undefined);
  const guestLimit = $derived(
    account
      ? "$" +
          account.caseUsd.toFixed(2) +
          " " +
          t("per guest investigation") +
          " · " +
          account.dailyCases +
          " " +
          t("per day") +
          " · " +
          t("One at a time")
      : "",
  );
  const busy = (key: string) => homeState.accountPending.includes(key);
</script>

<section
  id="hosted-settings"
  class="mt-4 border-t border-line pt-3"
  hidden={!account}
>
  <strong>{labels.t("Guest credits")}</strong>
  <p id="guest-limits">{guestLimit}</p>
  <p>{labels.t("People on the same network share the daily limit.")}</p>
  <p>
    {labels.t(
      "Your credit choice applies to new investigations. Saved cases keep their original setting.",
    )}
  </p>
</section>
<form
  id="email-form"
  class="mt-4 border-t border-line pt-3"
  hidden={!account?.accounts || !!account.email}
  onsubmit={(event) => {
    event.preventDefault();
    void homeState.actions?.signIn(email);
  }}
>
  <label class="font-semibold" for="account-email">
    {labels.t("Sign in by email")}
  </label>
  <p>{labels.t("Guest cases and keys stay separate from your account.")}</p>
  <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
    <input
      id="account-email"
      bind:value={email}
      type="email"
      required
      autocomplete="email"
      placeholder={labels.t("Email")}
      class="control compact flex-[1_1_10em] max-[380px]:basis-full"
    /><button
      class="control compact primary"
      id="send-link"
      disabled={busy("email")}
    >
      {labels.t("Send link")}
    </button>
  </div>
</form>
<div
  id="signed-in"
  class="mt-2 flex flex-wrap items-center justify-between gap-2"
  hidden={!account?.email}
>
  <span id="account-name" class="wrap-anywhere">
    {account?.email ?? ""}
  </span><button
    class="control compact"
    id="sign-out"
    disabled={busy("sign-out")}
    onclick={() => homeState.actions?.signOut()}
  >
    {labels.t("Sign out")}
  </button>
</div>
