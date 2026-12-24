import { homeState, funding } from "./home-state.svelte.ts";
import type { HomeSession } from "./home.ts";
import type { Provider } from "./models.ts";

export type Hosted = {
  email?: string | null;
  accounts: boolean;
  dailyCases: number;
  usage: { remaining: number; sponsored: boolean };
  storageLow: boolean;
  connected: Record<string, boolean>;
  caseUsd: number;
  guestModels: string[];
};
export const payers = ["openrouter", "exa"] as const;
export type Payer = (typeof payers)[number];
export type Funding = Record<Payer, "personal" | "guest">;

export function hostedControls(
  api: HomeSession["api"],
  refresh: () => Promise<void>,
) {
  function update(details: Hosted | null | undefined) {
    const previous = homeState.account;
    for (const id of payers)
      if (
        previous?.email !== details?.email ||
        !previous?.connected[id] ||
        !details?.connected[id]
      )
        homeState.useGuest[id] = false;
    homeState.account = details ?? undefined;
    homeState.configured = true;
  }

  function models(providers: Provider[]) {
    const account = homeState.account;
    if (!account || funding()?.openrouter === "personal") return providers;
    return providers.map((p) => ({ ...p, models: account.guestModels }));
  }

  let settingsRevision = 0;
  async function perform(action: string, work: () => Promise<void>) {
    if (homeState.accountPending.includes(action)) return;
    homeState.accountPending.push(action);
    homeState.accountMessage = "";
    const revision = settingsRevision;
    try {
      await work();
    } catch (e) {
      if (revision === settingsRevision)
        homeState.accountMessage = e instanceof Error ? e.message : String(e);
    } finally {
      homeState.accountPending = homeState.accountPending.filter(
        (item) => item !== action,
      );
    }
  }

  return {
    funding,
    models,
    update,
    closeSettings() {
      settingsRevision++;
      homeState.accountMessage = "";
    },
    signIn(email: string) {
      const revision = settingsRevision;
      return perform("email", async () => {
        await api("/api/email", { email });
        if (revision === settingsRevision)
          homeState.accountMessage =
            "Check your email. Open the link in this browser within 15 minutes.";
      });
    },
    signOut() {
      return perform("sign-out", async () => {
        await api("/api/sign-out", {});
        location.replace("/");
      });
    },
    saveKey(provider: Payer, key: string | null) {
      return perform(provider, async () => {
        await api("/api/keys", { provider, key }, "POST");
        await refresh();
      });
    },
    chooseFunding(provider: Payer, guest: boolean) {
      homeState.useGuest[provider] = guest;
      return perform(provider, refresh);
    },
    focus() {
      const account = homeState.account;
      if (!account) return;
      void perform("focus", async () => {
        if (document.querySelector("#settings[open]")) {
          await refresh();
          return;
        }
        const { hosted } = await api("/api/config");
        if (homeState.account === account && hosted)
          update({
            ...account,
            usage: hosted.usage,
            storageLow: hosted.storageLow,
          });
      });
    },
    get signedIn() {
      return !!homeState.account?.email;
    },
    get enabled() {
      return !!homeState.account;
    },
    async boot() {
      if (location.hash.startsWith("#sign-in=")) {
        const token = location.hash.slice("#sign-in=".length);
        history.replaceState(null, "", "/");
        await api("/api/sign-in", { token });
      }
    },
  };
}
