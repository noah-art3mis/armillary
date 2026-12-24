import { $, button, node } from "./dom.js";
import { thumbnail } from "./thumbnail.js";
import { installChoices } from "./models.js";
import { caseUrl } from "./transport.js";
import { icon } from "./icons.js";
export function homeScreen({
  api,
  t,
  operation,
  revision,
  account,
  caseHash,
  current,
  intake,
  error,
}) {
  let caseTitles = new Map();
  $("new-case").hidden = false;
  const newInvestigation = $("new-case").cloneNode(true);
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
  $("new-case").onclick = $("close-saved").onclick = () => $("saved").close();
  $("saved").onclick = (e) => {
    if (
      e.target === $("saved") &&
      e.clientX < $("saved").getBoundingClientRect().left
    )
      $("saved").close();
  };
  $("home-library").prepend(
    $("menu-library").querySelector("svg").cloneNode(true),
  );
  for (const id of ["menu-library", "home-library"]) {
    $(id).onclick = () => {
      $("menu").hidePopover();
      $("backup-error").textContent = "";
      $("zip-help").hidden = !account.enabled;
      $("guest-history").hidden = !account.enabled || account.signedIn;
      $("saved").showModal();
      showCases();
    };
  }
  const deletion = $("delete-case");
  function confirmDeletion(trigger, id) {
    const confirm = $("confirm-delete");
    confirm.onclick = () =>
      operation(confirm, async () => {
        deletion.hidePopover();
        await api(caseUrl(id), undefined, "DELETE");
        if (current()?.id === id) location.hash = "";
        else await showCases();
      });
    deletion.onbeforetoggle = (event) =>
      trigger.setAttribute("aria-expanded", event.newState === "open");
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
  $("saved").addEventListener("scroll", () => deletion.hidePopover());
  window.addEventListener("resize", () => deletion.hidePopover());
  function providerSettings(provider) {
    $("access").textContent = t(provider?.reason) ?? "";
  }
  async function home() {
    const n = revision();
    const { providers, cases, searchProviders, hosted } =
      await api("/api/config");
    if (n !== revision()) return;
    account.update(hosted);
    caseTitles = new Map(cases.map((c) => [c.id, c.title]));
    const live = providers.filter((p) => p.id !== "airport");
    const select = $("provider");
    installChoices(account.models(live), searchProviders, t);
    const update = () => {
      const p = live.find((p) => p.id === select.value);
      providerSettings(p);
      $("begin").disabled = intake.submitting;
      $("begin").dataset.available = String(!!p?.available);
    };
    select.onchange = update;
    update();
    $("home").hidden = !!current();
  }
  const previews = new WeakMap();
  const visible = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries)
      if (isIntersecting && target.isConnected && previews.has(target)) {
        visible.unobserve(target);
        target.replaceWith(thumbnail(previews.get(target)));
      }
  });
  $("saved").addEventListener("close", () => visible.disconnect());
  let listRequest = 0;
  async function showCases() {
    const request = ++listRequest;
    const active = () => request === listRequest && $("saved").open;
    visible.disconnect();
    $("cases").replaceChildren();
    $("empty").hidden = $("export-all").hidden = true;
    $("list-error").textContent = "";
    $("list-loading").hidden = false;
    let cases;
    try {
      cases = await api("/api/cases");
    } catch (e) {
      if (active()) $("list-error").textContent = e.message;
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
        link.onclick = () => $("saved").close();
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
  $("settings-toggle").onclick = async () => {
    $("menu").hidePopover();
    if (current()) {
      const owner = revision();
      try {
        const { providers, hosted } = await api("/api/config");
        if (owner !== revision()) return;
        account.update(hosted);
        providerSettings(providers.find((p) => p.id === current().provider));
      } catch (e) {
        error(e.message);
        return;
      }
    }
    $("settings").showModal();
  };
  $("open-privacy").onclick = () => $("privacy").showModal();
  $("close-privacy").onclick = () => $("privacy").close();
  $("close-settings").onclick = () => $("settings").close();
  return { home, title: (id) => caseTitles.get(id) };
}
