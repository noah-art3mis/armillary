import type { SubmissionFile } from "../application/session.ts";
import type { Sample } from "./benchmarks.ts";
import type { hostedControls } from "./hosted.ts";
import type { HomeSession } from "./home.ts";
import { displayTime, parseTime } from "./time.ts";
import { element as $, node, button } from "./elements.ts";
export function installIntake(
  session: HomeSession,
  account: ReturnType<typeof hostedControls>,
  home: () => Promise<void>,
  caseHash: (id: string) => string,
  ensureReady: () => Promise<boolean>,
) {
  const { api, t, navigate, error } = session;
  let submitting = false;
  let files: File[] = [];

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
  $("submit-case").onsubmit = async (e) => {
    e.preventDefault();
    const begin = $<HTMLButtonElement>("begin");
    if (begin.disabled) return;
    if (begin.dataset.available === "false") {
      begin.disabled = true;
      try {
        if (!(await ensureReady())) return;
      } finally {
        begin.disabled = false;
      }
    }
    await create();
  };
  $<HTMLTextAreaElement>("claim").oninput = () =>
    ($("sample-id").hidden = true);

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

  return {
    openSample,
    get submitting() {
      return submitting;
    },
  };
}
