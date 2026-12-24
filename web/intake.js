import { $, button, node } from "./dom.js";
import { displayTime, parseTime } from "./time.js";
export function intake({
  api,
  t,
  account,
  revision,
  error,
  navigate,
  home,
  caseHash,
}) {
  let files = [],
    submitting = false;
  let thumbnails = [];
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
  function attach(list) {
    files.push(...list);
    attachments();
  }
  $("attach").onclick = () => $("files").click();
  $("files").onchange = (e) => {
    attach(e.target.files);
    e.target.value = "";
  };
  $("claim").onpaste = (e) => {
    if (e.clipboardData.files.length) attach(e.clipboardData.files);
  };
  function encode(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve({
          name: file.name,
          type: file.type,
          data: reader.result.split(",")[1],
        });
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }
  const timeInput = $("source-date"),
    picker = $("date-picker");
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
    $("context-toggle").setAttribute("aria-expanded", !$("context").hidden);
  };
  async function create() {
    if (submitting || $("begin").disabled) return;
    const n = revision();
    const input = $("claim").value;
    const text = input.trim();
    const provider = $("provider").value;
    const modelId = $("provider").dataset.modelId;
    const searchProvider = $("search-provider").value;
    const limit = $("budget");
    if (!limit.validity.valid) {
      $("settings").showModal();
      limit.reportValidity();
      return;
    }
    const amount = limit.value ? limit.valueAsNumber : undefined;
    const draftTime = timeInput.value;
    const time = parseTime(draftTime),
      place = $("source-place").value.trim();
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
    $("begin").disabled = true;
    error("");
    try {
      const encoded = await Promise.all(uploads.map(encode));
      if (n !== revision()) return;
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
      if (n !== revision()) return;
      files = files.filter((f) => !uploads.includes(f));
      attachments();
      if (timeInput.value === draftTime) timeInput.value = "";
      if ($("source-place").value.trim() === place)
        $("source-place").value = "";
      if ($("claim").value === input) {
        $("claim").value = "";
        $("sample-id").hidden = true;
      }
      history.pushState(null, "", caseHash(data.id));
      navigate(data);
    } catch (e) {
      if (
        n === revision() &&
        account.enabled &&
        (e.code === "guest_limit" || e.status === 507)
      )
        await home().catch(() => {});
      if (n === revision()) error(e.message);
    } finally {
      submitting = false;
      $("begin").disabled = false;
    }
  }
  $("submit-case").onsubmit = (e) => {
    e.preventDefault();
    if ($("begin").dataset.available === "false") $("settings").showModal();
    else create();
  };
  $("claim").oninput = () => ($("sample-id").hidden = true);
  async function openSample(item) {
    if (submitting) return;
    if (
      $("message").value &&
      !confirm(t("Discard your unsent message and open this claim?"))
    )
      return;
    const claim = $("claim"),
      time = $("source-date"),
      place = $("source-place");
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
    $("benchmark").close();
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
