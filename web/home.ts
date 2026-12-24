import { writable } from "svelte/store";
import { flushSync } from "svelte";
import { installIntake } from "./intake.ts";
import { installBenchmarks } from "./benchmarks.ts";
import { element as $ } from "./elements.ts";
import { caseUrl, type transport } from "./transport.ts";
import { hostedControls, type Hosted } from "./hosted.ts";
import { homeState, localReady, type LocalKeys } from "./home-state.svelte.ts";
import { installChoices, type Provider } from "./models.ts";
import { transfers } from "./transfers.svelte.ts";
import type { Investigation } from "./workspace.ts";

export const caseHash = (id: string) => "#case=" + encodeURIComponent(id);

export type Summary = {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
  graph: [number, string, string?][];
};
export type Configuration = {
  providers: Provider[];
  cases: Pick<Summary, "id" | "title">[];
  searchProviders: Provider[];
  localKeys?: LocalKeys;
  hosted?: Hosted | null;
};
export type HomeSession = {
  readonly revision: number;
  readonly current?: Pick<Investigation, "id" | "provider">;
  api: ReturnType<typeof transport>["api"];
  operation: (button: HTMLButtonElement, task: () => Promise<void>) => void;
  error: (message: string) => void;
  navigate: (data?: Investigation) => Promise<void>;
  t: (label: string) => string;
};
type Library = {
  hosted: boolean;
  guest: boolean;
  t: HomeSession["t"];
  remove: (button: HTMLButtonElement, id: string) => void;
  cases?: Summary[];
  error?: string;
};
export const library = writable<Library | null>(null);

export function installHome(session: HomeSession) {
  const { api, operation, error, t } = session;
  homeState.t = (key) => t(key);
  homeState.api = api;
  const account = hostedControls(api, home);
  const dialog = $<HTMLDialogElement>("settings");
  const saved = $<HTMLDialogElement>("saved");
  const intake = installIntake(session, account, home, caseHash, async () => {
    if (!homeState.localKeys) {
      dialog.showModal();
      return false;
    }
    if (!(await refreshSettings())) return false;
    if (localReady()) return true;
    homeState.setup?.();
    return false;
  });
  let initial = true;
  let caseTitles = new Map<string, string>();
  let configRequest = 0;

  async function readConfig(): Promise<Configuration | undefined> {
    const revision = session.revision;
    const request = ++configRequest;
    const active = () =>
      session.revision === revision && request === configRequest;
    try {
      const config: Configuration = await api("/api/config");
      return active() ? config : undefined;
    } catch (e) {
      if (active()) throw e;
    }
  }

  function updateSettings({
    hosted,
    localKeys,
    providers,
    searchProviders,
    cases,
  }: Configuration) {
    homeState.t = (key) => t(key);
    account.update(hosted);
    homeState.localKeys = localKeys;
    homeState.access = localKeys
      ? undefined
      : providers.find((p) => p.id === session.current?.provider)?.reason;
    const live = providers.filter((p) => p.id !== "airport");
    installChoices(account.models(live), searchProviders, t);
    caseTitles = new Map(cases.map((c) => [c.id, c.title]));
  }

  async function home() {
    const revision = session.revision;
    const config = await readConfig();
    if (revision !== session.revision) return;
    flushSync(() => {
      if (config) updateSettings(config);
      homeState.visible = !session.current;
    });
    if (!config) return;
    if (
      initial &&
      !session.current &&
      !config.cases.length &&
      !localReady() &&
      !location.hash
    )
      homeState.setup?.();
    initial = false;
  }
  installBenchmarks({
    hosted: () => account.enabled,
    api,
    t,
    openSample: intake.openSample,
    busy: () => homeState.submitting,
  });
  async function refreshSettings() {
    if (!session.current && !homeState.localKeys) return true;
    try {
      const config = await readConfig();
      if (!config) return false;
      flushSync(() => updateSettings(config));
      return true;
    } catch (e) {
      error(e instanceof Error ? e.message : String(e));
      return false;
    }
  }

  async function showSettings(focusEmail = false) {
    $("menu").hidePopover();
    if (await refreshSettings()) {
      dialog.showModal();
      if (focusEmail && !account.signedIn) $("account-email").focus();
    }
  }

  function showLibrary() {
    $("menu").hidePopover();
    transfers.warning = "";
    flushSync(() => {
      void showCases();
    });
    saved.showModal();
  }

  function remove(button: HTMLButtonElement, id: string) {
    operation(button, async () => {
      await api(caseUrl(id), undefined, "DELETE");
      if (session.current?.id === id) location.hash = "";
      else await showCases();
    });
  }
  let listRequest = 0;
  async function showCases() {
    const request = ++listRequest;
    const active = () => request === listRequest && saved.open;
    const state = {
      hosted: account.enabled,
      guest: account.enabled && !account.signedIn,
      t,
      remove,
    };
    library.set(state);
    try {
      const cases: Summary[] = await api("/api/cases");
      if (!active()) return;
      caseTitles = new Map(cases.map((c) => [c.id, c.title]));
      library.set({ ...state, cases });
    } catch (e) {
      if (active())
        library.set({
          ...state,
          error: e instanceof Error ? e.message : String(e),
        });
    }
  }

  homeState.actions = {
    showSettings,
    showLibrary,
    submit: intake.submit,
    attach: intake.attach,
    deleteAttachment: intake.deleteAttachment,
    releaseDraft: intake.releaseDraft,
    saveKey: account.saveKey,
    chooseFunding: account.chooseFunding,
    signIn: account.signIn,
    signOut: account.signOut,
    closeSettings: account.closeSettings,
    focus: account.focus,
  };
  return { home, account, caseTitle: (id: string) => caseTitles.get(id) };
}
