import { workspace } from "./workspace.svelte.ts";
import { flushSync } from "svelte";
import { get } from "svelte/store";
import type { SubmissionFile } from "../application/session.ts";
import type { Sample } from "./benchmarks.ts";
import type { hostedControls } from "./hosted.ts";
import type { HomeSession } from "./home.ts";
import { homeState, localReady, type Attachment } from "./home-state.svelte.ts";
import { models, search } from "./models.ts";
import { parseTime } from "./time.ts";
import { element as $ } from "./elements.ts";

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

export function installIntake(
  session: HomeSession,
  account: ReturnType<typeof hostedControls>,
  home: () => Promise<void>,
  caseHash: (id: string) => string,
  ensureReady: () => Promise<boolean>,
) {
  const { api, t, navigate, error } = session;
  const draft = homeState.draft;
  function attach(list: FileList | null) {
    if (!list) return;
    draft.attachments.push(
      ...Array.from(list, (file) => ({
        file,
        preview: file.type.startsWith("image/")
          ? URL.createObjectURL(file)
          : undefined,
      })),
    );
  }
  function removeAll(removed: Attachment[]) {
    draft.attachments = draft.attachments.filter(
      (item) => !removed.includes(item),
    );
    for (const { preview } of removed)
      if (preview) URL.revokeObjectURL(preview);
  }
  async function submit() {
    if (homeState.submitting) return;
    const n = session.revision;
    const input = draft.claim;
    const text = input.trim();
    const selected = get(models).selected;
    const provider = selected?.provider.id ?? "";
    const modelId = selected?.modelId;
    const searchProvider = get(search).selected?.provider.id ?? "";
    const amount = homeState.budget;
    const limit = $<HTMLInputElement>("budget");
    if (!limit.validity.valid) {
      $<HTMLDialogElement>("settings").showModal();
      limit.reportValidity();
      return;
    }
    const draftTime = draft.time;
    const time = parseTime(draftTime);
    const draftPlace = draft.place;
    const place = draftPlace.trim();
    if (draftTime.trim() && !time) {
      flushSync(() => {
        draft.contextOpen = true;
      });
      $("source-date").focus();
      return error(t("Enter a valid local date and time (DD/MM/YYYY HH:mm)."));
    }
    const sample = draft.sample;
    const endPublishedDate =
      sample?.endPublishedDate ||
      (time ? new Date(time).toISOString() : undefined);
    const uploads = [...draft.attachments];
    const funding = account.funding();
    const hosted = account.enabled;
    const available = homeState.localKeys
      ? localReady()
      : !!selected?.provider.available;
    homeState.submitting = true;
    error("");
    try {
      if (!available && !(await ensureReady())) return;
      if (!text && !uploads.length)
        return error(t("Enter a claim or attach a file."));
      const encoded = await Promise.all(
        uploads.map(({ file }) => encode(file)),
      );
      if (n !== session.revision) return;
      const data = await api("/api/cases", {
        provider,
        modelId,
        searchProvider,
        text,
        files: encoded,
        funding,
        benchmark: !hosted && sample ? true : undefined,
        sampleId: hosted ? sample?.id : undefined,
        endPublishedDate,
        time: time || sample?.date || undefined,
        place: place || undefined,
        budget: amount,
      });
      if (n !== session.revision) return;
      removeAll(uploads);
      if (draft.time === draftTime) draft.time = "";
      if (draft.place === draftPlace) draft.place = "";
      if (draft.claim === input && draft.sample === sample) {
        draft.claim = "";
        draft.sample = undefined;
      }
      history.pushState(null, "", caseHash(data.id));
      void navigate(data);
    } catch (e) {
      if (
        n === session.revision &&
        hosted &&
        e instanceof Error &&
        (("code" in e && e.code === "guest_limit") ||
          ("status" in e && e.status === 507))
      )
        await home().catch(() => {});
      if (n === session.revision)
        error(e instanceof Error ? e.message : String(e));
    } finally {
      homeState.submitting = false;
    }
  }

  async function openSample(item: Sample) {
    if (homeState.submitting) return;
    if (
      workspace.message &&
      !confirm(t("Discard your unsent message and open this claim?"))
    )
      return;
    if (
      ((draft.claim && !draft.sample) ||
        draft.attachments.length ||
        draft.time ||
        draft.place) &&
      !confirm(
        t(
          "Replace the current claim, files, time and place with this example?",
        ),
      )
    )
      return;
    $<HTMLDialogElement>("benchmark").close();
    removeAll(draft.attachments);
    draft.time = draft.place = "";
    draft.claim = item.claim;
    draft.sample = item;
    if (!homeState.visible) {
      history.pushState(null, "", "#start");
      await navigate();
    }
    if (homeState.visible) $("claim").focus();
  }

  return {
    openSample,
    submit,
    attach,
    deleteAttachment: (attachment: Attachment) => removeAll([attachment]),
    releaseDraft: () => removeAll(draft.attachments),
  };
}
