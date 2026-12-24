<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import { workspace } from "./workspace.svelte.ts";
  import { flushSync } from "svelte";
  let sheet: HTMLDialogElement;
  let amount = $state<number>();
  let owner: string | undefined;
  export function editBudget() {
    owner = workspace.view?.id;
    flushSync(() => (amount = workspace.budget ?? undefined));
    sheet.returnValue = "";
    sheet.showModal();
  }
  function apply() {
    if (
      sheet.returnValue === "apply" &&
      owner &&
      owner === workspace.view?.id
    ) {
      workspace.budget = amount ?? null;
      workspace.onFrame(workspace.view);
    }
  }

  import { transfers } from "./transfers.svelte.ts";
  import Knowledge from "./Knowledge.svelte";
</script>

<dialog
  id="budget-sheet"
  bind:this={sheet}
  onclose={apply}
  class="w-[min(430px,90vw)] p-[22px] border border-line rounded-xl bg-panel text-ink m-auto"
  aria-labelledby="budget-title"
>
  <form method="dialog">
    <h3 id="budget-title" class="block mb-4.5">
      {labels.t("Spending budget")}
    </h3>
    <label class="block mb-4.5">
      USD
      <!-- svelte-ignore a11y_autofocus (initial focus when the user opens this dialog) -->
      <input
        class="control block w-full mt-2 [appearance:textfield]"
        id="amount"
        bind:value={amount}
        autofocus
        type="number"
        min="0"
        step="any"
        placeholder={labels.t("Optional")}
      />
    </label>
    <p class="block mb-4.5">
      {labels.t("Leave blank to clear the budget.")}<span id="resume-hint">
        {labels.t("The new amount applies when you resume.")}
      </span>
    </p>
    <div class="budget-actions flex flex-row-reverse justify-end gap-2">
      <button value="apply" class="control primary">
        {labels.t("Apply")}
      </button><button class="control" value="cancel" formnovalidate>
        {labels.t("Cancel")}
      </button>
    </div>
  </form>
</dialog>
<Knowledge />
<input
  type="file"
  id="archive"
  onchangecapture={(e) => transfers.read(e.currentTarget)}
  accept=".json"
  hidden
/>
