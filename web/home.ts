import { mount, flushSync } from "svelte";
import Connections from "./Connections.svelte";
import { installIntake } from "./intake.ts";
import { installBenchmarks } from "./benchmarks.ts";
import { element as $ } from "./elements.ts";

import { caseUrl, type transport } from "./transport.ts";
import { hostedControls } from "./hosted.ts";

import { writable } from "svelte/store";
import { budgetPreview, installChoices, type Provider } from "./models.ts";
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
  localKeys?: Record<string, "missing" | "external" | "saved">;
  hosted: Parameters<ReturnType<typeof hostedControls>["update"]>[0];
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
  const account = hostedControls(api, t, home);
  const dialog = $<HTMLDialogElement>("settings");
  const connections = mount(Connections, {
    target: $("local-connections"),
    props: {
      dialog,
      api,
      changed: () => {
        $("begin").dataset.available = String(connections.ready());
      },
    },
  });
  const intake = installIntake(session, account, home, caseHash, async () => {
    if (!(await refreshSettings())) return false;
    if (connections.ready()) return true;
    connections.setup();
    return false;
  });
  let initial = true;
  let caseTitles = new Map<string, string>();
  function providerSettings(provider?: Provider) {
    $("access").textContent = provider?.reason ? t(provider.reason) : "";
  }
  function updateSettings(
    hosted: Configuration["hosted"],
    localKeys: Configuration["localKeys"],
  ) {
    account.update(hosted);
    $("local-privacy").hidden = !localKeys;
    $("guest-privacy").hidden = !hosted;
    if (localKeys) {
      connections.update(localKeys, t);
      $("begin").dataset.available = String(connections.ready());
      $("allowance").textContent = $("cost-text").textContent;
    }
  }
  async function home() {
    const n = session.revision;
    const {
      providers,
      cases,
      searchProviders,
      hosted,
      localKeys,
    }: Configuration = await api("/api/config");
    if (n !== session.revision) return;
    updateSettings(hosted, localKeys);
    caseTitles = new Map(cases.map((c) => [c.id, c.title]));
    const live = providers.filter((p) => p.id !== "airport");
    const select = $<HTMLButtonElement>("provider");
    flushSync(() => installChoices(account.models(live), searchProviders, t));
    const budget = $<HTMLInputElement>("budget");
    const preview = () => {
      const example = !budget.value;
      const text = budget.validity.valid
        ? budgetPreview(
            select.dataset.modelId,
            example ? 1 : budget.valueAsNumber,
            t,
            document.documentElement.lang || "en",
          )
        : "";
      $("budget-preview").textContent =
        example && text ? t("Example only") + " · " + text : text;
    };
    if (localKeys) {
      budget.placeholder = t("e.g. 1.00");
      budget.oninput = preview;
    }
    const update = () => {
      if (localKeys) preview();
      const p = live.find((p) => p.id === select.value);
      providerSettings(localKeys ? undefined : p);
      $<HTMLButtonElement>("begin").disabled = intake.submitting;
      $<HTMLButtonElement>("begin").dataset.available = String(
        localKeys ? connections.ready() : !!p?.available,
      );
    };
    select.onchange = update;
    update();
    $("home").hidden = !!session.current;
    if (
      initial &&
      !session.current &&
      !cases.length &&
      (localKeys?.openrouter === "missing" || localKeys?.exa === "missing") &&
      !location.hash
    )
      connections.setup();
    initial = false;
  }
  $<HTMLButtonElement>("hosted-sample").onclick = () => {
    $("menu").hidePopover();
    if (intake.submitting) return;
    const owner = session.revision;
    operation($<HTMLButtonElement>("hosted-sample"), async () => {
      const item = await api("/api/averitec");
      if (owner === session.revision) await intake.openSample(item);
    });
  };
  installBenchmarks({
    api,
    t: (key) => t(key),
    openSample: intake.openSample,
    busy: () => intake.submitting,
  });
  async function refreshSettings() {
    if (session.current || dialog.hasAttribute("data-local")) {
      const owner = session.revision;
      try {
        const { providers, hosted, localKeys }: Configuration =
          await api("/api/config");
        if (owner !== session.revision) return false;
        updateSettings(hosted, localKeys);
        providerSettings(
          localKeys
            ? undefined
            : providers.find((p) => p.id === session.current?.provider),
        );
      } catch (e) {
        error(e instanceof Error ? e.message : String(e));
        return false;
      }
    }
    return true;
  }
  $("settings-toggle").onclick = async () => {
    $("menu").hidePopover();
    if (await refreshSettings()) dialog.showModal();
  };
  $("open-privacy").onclick = $("key-privacy").onclick = () =>
    $<HTMLDialogElement>("privacy").showModal();
  $("close-privacy").onclick = () => $<HTMLDialogElement>("privacy").close();
  $("close-settings").onclick = () => $<HTMLDialogElement>("settings").close();
  $("new-case").hidden = false;
  const newInvestigation = $("new-case").cloneNode(true) as HTMLElement;
  newInvestigation.id = "menu-new-case";
  newInvestigation.onclick = () => $("menu").hidePopover();
  $("new-case").before(newInvestigation);
  $("cases").before($("new-case"));
  const saved = $<HTMLDialogElement>("saved");
  $("new-case").onclick = () => saved.close();
  $("home-library").prepend(
    $("menu-library").querySelector("svg")!.cloneNode(true),
  );
  for (const id of ["menu-library", "home-library"]) {
    $(id).onclick = () => {
      $("menu").hidePopover();
      $("backup-error").textContent = "";
      flushSync(() => {
        void showCases();
      });
      saved.showModal();
    };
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
      const cases = await api("/api/cases");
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

  return { home, account, caseTitle: (id: string) => caseTitles.get(id) };
}
