import type { SubmissionFile } from "../application/session.ts";
import { installBenchmarks, type Sample } from "./benchmarks.ts";
import { element as $, button, node } from "./elements.ts";
import { displayTime, parseTime } from "./time.ts";
import { caseUrl, type transport } from "./transport.ts";
import { hostedControls } from "./hosted.js";
import { icon } from "./icons.ts";
import { installChoices } from "./models.js";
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
  hosted: Parameters<ReturnType<typeof hostedControls>["update"]>[0];
};

export function installHome(session: {
  readonly revision: number;
  readonly current?: Pick<Investigation, "id" | "provider">;
  api: ReturnType<typeof transport>["api"];
  operation: (button: HTMLButtonElement, task: () => Promise<void>) => void;
  error: (message: string) => void;
  navigate: (data?: Investigation) => Promise<void>;
  t: (label: string) => string;
}) {
  const { api, operation, error, navigate, t } = session;
  const account = hostedControls(api, t, home);
  let submitting = false;
  let files: File[] = [];
  let caseTitles = new Map<string, string>();
  let thumbnails: string[] = [];
  function attachments() {
    for (const url of thumbnails) URL.revokeObjectURL(url);
    thumbnails = [];
    $("uploads").replaceChildren(
      ...files.map((file, i) => {
        const remove = button(file.name + " ×", () => {
          files.splice(i, 1);
          attachments();
        });
        if (file.type.startsWith("image/")) {
          const image = node("img", "");
          image.alt = "";
          image.src = URL.createObjectURL(file);
          thumbnails.push(image.src);
          remove.prepend(image);
        }
        return remove;
      }),
    );
  }
  function attach(list: FileList | null) {
    if (list) files.push(...list);
    attachments();
  }
  $("attach").onclick = () => $<HTMLInputElement>("files").click();
  $<HTMLInputElement>("files").onchange = () => {
    attach($<HTMLInputElement>("files").files);
    $<HTMLInputElement>("files").value = "";
  };
  $<HTMLTextAreaElement>("claim").onpaste = (e) => {
    if (e.clipboardData?.files.length) attach(e.clipboardData.files);
  };
  function encode(file: File) {
    return new Promise<SubmissionFile>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve({
          name: file.name,
          type: file.type,
          data: String(reader.result).split(",")[1],
        });
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }
  const timeInput = $<HTMLInputElement>("source-date"),
    picker = $<HTMLInputElement>("date-picker");
  $("pick-time").onclick = () => {
    picker.value = parseTime(timeInput.value) ?? "";
    if (picker.showPicker) picker.showPicker();
    else picker.click();
  };
  picker.oninput = () => {
    timeInput.value = displayTime(picker.value);
  };
  timeInput.onchange = () => {
    const time = parseTime(timeInput.value);
    if (time) timeInput.value = displayTime(time);
  };
  $("context-toggle").onclick = () => {
    $("context").hidden = !$("context").hidden;
    $("context-toggle").setAttribute(
      "aria-expanded",
      String(!$("context").hidden),
    );
  };
  function providerSettings(provider?: Provider) {
    $("access").textContent = provider?.reason ? t(provider.reason) : "";
  }
  async function home() {
    const n = session.revision;
    const { providers, cases, searchProviders, hosted }: Configuration =
      await api("/api/config");
    if (n !== session.revision) return;
    account.update(hosted);
    caseTitles = new Map(cases.map((c) => [c.id, c.title]));
    const live = providers.filter((p) => p.id !== "airport");
    const select = $<HTMLButtonElement>("provider");
    installChoices(account.models(live), searchProviders, t);
    const update = () => {
      const p = live.find((p) => p.id === select.value);
      providerSettings(p);
      $<HTMLButtonElement>("begin").disabled = submitting;
      $<HTMLButtonElement>("begin").dataset.available = String(!!p?.available);
    };
    select.onchange = update;
    update();
    $("home").hidden = !!session.current;
  }
  async function create() {
    if (submitting || $<HTMLButtonElement>("begin").disabled) return;
    const n = session.revision;
    const input = $<HTMLTextAreaElement>("claim").value;
    const text = input.trim();
    const provider = $<HTMLButtonElement>("provider").value;
    const modelId = $<HTMLButtonElement>("provider").dataset.modelId;
    const searchProvider = $<HTMLButtonElement>("search-provider").value;
    const limit = $<HTMLInputElement>("budget");
    if (!limit.validity.valid) {
      $<HTMLDialogElement>("settings").showModal();
      limit.reportValidity();
      return;
    }
    const amount = limit.value ? limit.valueAsNumber : undefined;
    const draftTime = timeInput.value;
    const time = parseTime(draftTime),
      place = $<HTMLInputElement>("source-place").value.trim();
    if (draftTime.trim() && !time) {
      if ($("context").hidden) $("context-toggle").click();
      timeInput.focus();
      return error(t("Enter a valid local date and time (DD/MM/YYYY HH:mm)."));
    }
    const endPublishedDate =
      (!$("sample-id").hidden && $("sample-id").dataset.cutoff) ||
      (time ? new Date(time).toISOString() : undefined);
    const uploads = [...files];
    if (!text && !uploads.length)
      return error(t("Enter a claim or attach a file."));
    submitting = true;
    $<HTMLButtonElement>("begin").disabled = true;
    error("");
    try {
      const encoded = await Promise.all(uploads.map(encode));
      if (n !== session.revision) return;
      const data = await api("/api/cases", {
        provider,
        modelId,
        searchProvider,
        text,
        files: encoded,
        funding: account.funding(),
        sampleId:
          account.enabled && !$("sample-id").hidden
            ? $("sample-id").dataset.id
            : undefined,
        endPublishedDate,
        time:
          time ||
          (!$("sample-id").hidden && $("sample-id").dataset.date) ||
          undefined,
        place: place || undefined,
        budget: amount,
      });
      if (n !== session.revision) return;
      files = files.filter((f) => !uploads.includes(f));
      attachments();
      if (timeInput.value === draftTime) timeInput.value = "";
      if ($<HTMLInputElement>("source-place").value.trim() === place)
        $<HTMLInputElement>("source-place").value = "";
      if ($<HTMLTextAreaElement>("claim").value === input) {
        $<HTMLTextAreaElement>("claim").value = "";
        $("sample-id").hidden = true;
      }
      history.pushState(null, "", caseHash(data.id));
      navigate(data);
    } catch (e) {
      if (
        n === session.revision &&
        account.enabled &&
        e instanceof Error &&
        (("code" in e && e.code === "guest_limit") ||
          ("status" in e && e.status === 507))
      )
        await home().catch(() => {});
      if (n === session.revision)
        error(e instanceof Error ? e.message : String(e));
    } finally {
      submitting = false;
      $<HTMLButtonElement>("begin").disabled = false;
    }
  }
  $("submit-case").onsubmit = (e) => {
    e.preventDefault();
    if ($<HTMLButtonElement>("begin").dataset.available === "false")
      $<HTMLDialogElement>("settings").showModal();
    else create();
  };
  $<HTMLTextAreaElement>("claim").oninput = () =>
    ($("sample-id").hidden = true);

  $<HTMLButtonElement>("hosted-sample").onclick = () => {
    $("menu").hidePopover();
    if (submitting) return;
    const owner = session.revision;
    operation($<HTMLButtonElement>("hosted-sample"), async () => {
      const item = await api("/api/averitec");
      if (owner === session.revision) await openSample(item);
    });
  };
  installBenchmarks({
    api,
    t: (key) => t(key),
    openSample,
    busy: () => submitting,
  });
  async function openSample(item: Sample) {
    if (submitting) return;
    if (
      $<HTMLTextAreaElement>("message").value &&
      !confirm(t("Discard your unsent message and open this claim?"))
    )
      return;
    const claim = $<HTMLTextAreaElement>("claim"),
      time = $<HTMLInputElement>("source-date"),
      place = $<HTMLInputElement>("source-place");
    if (
      ((claim.value && $("sample-id").hidden) ||
        files.length ||
        time.value ||
        place.value) &&
      !confirm(
        t(
          "Replace the current claim, files, time and place with this example?",
        ),
      )
    )
      return;
    $<HTMLDialogElement>("benchmark").close();
    files = [];
    attachments();
    time.value = place.value = "";
    claim.value = item.claim;
    $("sample-id").dataset.id = item.id;
    $("sample-id").dataset.date = item.date ?? "";
    $("sample-id").dataset.cutoff = item.endPublishedDate ?? "";
    $("sample-id").textContent =
      item.id +
      (item.endPublishedDate
        ? " · Exa · " +
          t("Published before") +
          " " +
          displayTime(item.endPublishedDate)
        : " · " + t("No date cutoff"));
    $("sample-id").hidden = false;
    if ($("home").hidden) {
      history.pushState(null, "", "#start");
      await navigate();
    }
    if (!$("home").hidden) claim.focus();
  }

  $("settings-toggle").onclick = async () => {
    $("menu").hidePopover();
    if (session.current) {
      const owner = session.revision;
      try {
        const { providers, hosted }: Configuration = await api("/api/config");
        if (owner !== session.revision) return;
        account.update(hosted);
        providerSettings(
          providers.find((p) => p.id === session.current?.provider),
        );
      } catch (e) {
        error(e instanceof Error ? e.message : String(e));
        return;
      }
    }
    $<HTMLDialogElement>("settings").showModal();
  };
  $("open-privacy").onclick = () => $<HTMLDialogElement>("privacy").showModal();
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
