import { mount } from "svelte";
import Connections from "./Connections.svelte";
import { installIntake } from "./intake.ts";
import { installBenchmarks } from "./benchmarks.ts";
import { element as $, button, node } from "./elements.ts";

import { caseUrl, type transport } from "./transport.ts";
import { hostedControls } from "./hosted.js";
import { icon } from "./icons.ts";
import { budgetPreview, installChoices } from "./models.js";
import { thumbnail } from "./thumbnail.ts";
import type { Investigation } from "./workspace.ts";

export const caseHash = (id: string) => "#case=" + encodeURIComponent(id);

export type Summary = {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
  graph: [number, string, string?][];
};
type Provider = { id: string; available: boolean; reason?: string };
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
  const intake = installIntake(
    session,
    account,
    home,
    caseHash,
    connections.setup,
  );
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
    installChoices(account.models(live), searchProviders, t);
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
  $("settings-toggle").onclick = async () => {
    $("menu").hidePopover();
    if (session.current) {
      const owner = session.revision;
      try {
        const { providers, hosted, localKeys }: Configuration =
          await api("/api/config");
        if (owner !== session.revision) return;
        updateSettings(hosted, localKeys);
        providerSettings(
          localKeys
            ? undefined
            : providers.find((p) => p.id === session.current?.provider),
        );
      } catch (e) {
        error(e instanceof Error ? e.message : String(e));
        return;
      }
    }
    $<HTMLDialogElement>("settings").showModal();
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
  $("case-title").after($("open-report"));
  $("open-report").classList.add(
    "control",
    "compact",
    "primary",
    "report-link",
  );
  $("new-case").onclick = $("close-saved").onclick = () =>
    $<HTMLDialogElement>("saved").close();
  $<HTMLDialogElement>("saved").onclick = (e) => {
    if (
      e.target === $<HTMLDialogElement>("saved") &&
      e.clientX < $<HTMLDialogElement>("saved").getBoundingClientRect().left
    )
      $<HTMLDialogElement>("saved").close();
  };
  $("home-library").prepend(
    $("menu-library").querySelector("svg")!.cloneNode(true),
  );
  for (const id of ["menu-library", "home-library"]) {
    $(id).onclick = () => {
      $("menu").hidePopover();
      $("backup-error").textContent = "";
      $("zip-help").hidden = !account.enabled;
      $("guest-history").hidden = !account.enabled || account.signedIn;
      $<HTMLDialogElement>("saved").showModal();
      showCases();
    };
  }
  const deletion = $("delete-case");
  function confirmDeletion(trigger: HTMLButtonElement, id: string) {
    const confirm = $<HTMLButtonElement>("confirm-delete");
    confirm.onclick = () =>
      operation(confirm, async () => {
        deletion.hidePopover();
        await api(caseUrl(id), undefined, "DELETE");
        if (session.current?.id === id) location.hash = "";
        else await showCases();
      });
    deletion.onbeforetoggle = (event) =>
      trigger.setAttribute("aria-expanded", String(event.newState === "open"));
    deletion.showPopover({ source: trigger });
    const box = trigger.getBoundingClientRect();
    const gap = parseFloat(
      getComputedStyle(deletion).getPropertyValue("--space-2"),
    );
    deletion.style.left =
      Math.max(gap, box.right - deletion.offsetWidth) + "px";
    const above = box.top - gap - deletion.offsetHeight;
    deletion.style.top =
      (box.bottom + gap + deletion.offsetHeight <= innerHeight
        ? box.bottom + gap
        : Math.max(gap, above)) + "px";
  }
  $<HTMLDialogElement>("saved").addEventListener("scroll", () =>
    deletion.hidePopover(),
  );
  window.addEventListener("resize", () => deletion.hidePopover());
  const previews = new WeakMap();
  const visible = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries)
      if (isIntersecting && target.isConnected && previews.has(target)) {
        visible.unobserve(target);
        target.replaceWith(thumbnail(previews.get(target)));
      }
  });
  $<HTMLDialogElement>("saved").addEventListener("close", () =>
    visible.disconnect(),
  );
  let listRequest = 0;
  async function showCases() {
    const request = ++listRequest;
    const active = () =>
      request === listRequest && $<HTMLDialogElement>("saved").open;
    visible.disconnect();
    $("cases").replaceChildren();
    $("empty").hidden = $("export-all").hidden = true;
    $("list-error").textContent = "";
    $("list-loading").hidden = false;
    let cases: Summary[];
    try {
      cases = await api("/api/cases");
    } catch (e) {
      if (active())
        $("list-error").textContent =
          e instanceof Error ? e.message : String(e);
      return;
    } finally {
      if (active()) $("list-loading").hidden = true;
    }
    if (!active()) return;
    caseTitles = new Map(cases.map((c) => [c.id, c.title]));
    $("cases").replaceChildren(
      ...cases.map((c) => {
        const row = node("div", "");
        const link = node("a");
        const title = node("span", c.title);
        const slot = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "svg",
        );
        slot.setAttribute("aria-hidden", "true");
        previews.set(slot, c.graph);
        visible.observe(slot);
        link.append(slot, title);
        link.href = caseHash(c.id);
        link.onclick = () => $<HTMLDialogElement>("saved").close();
        const timestamp = node(
          "small",
          t(c.status) +
            " · " +
            new Date(c.updatedAt).toLocaleString(
              document.documentElement.lang === "en"
                ? "en-GB"
                : document.documentElement.lang,
              {
                dateStyle: "short",
                timeStyle: "short",
                hourCycle: "h23",
              },
            ),
        );
        const remove = button("", () => confirmDeletion(remove, c.id));
        remove.classList.add("delete-case");
        remove.setAttribute("aria-label", t("Delete investigation"));
        remove.setAttribute("aria-expanded", "false");
        remove.setAttribute("aria-controls", deletion.id);
        remove.innerHTML = icon("delete");
        row.append(link, timestamp, remove);
        return row;
      }),
    );
    $("empty").hidden = cases.length > 0;
    $("export-all").hidden = !account.enabled || !cases.length;
  }

  return { home, account, caseTitle: (id: string) => caseTitles.get(id) };
}
