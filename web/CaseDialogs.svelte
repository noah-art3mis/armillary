<dialog
  id="budget-sheet"
  class="w-[min(430px,90vw)] p-[22px] bg-panel text-ink m-auto"
  aria-labelledby="budget-title"
>
  <form method="dialog">
    <h3 id="budget-title">Spending budget</h3>
    <label>
      USD
      <!-- svelte-ignore a11y_autofocus (initial focus when the user opens this dialog) -->
      <input
        id="amount"
        autofocus
        type="number"
        min="0"
        step="any"
        placeholder="Optional"
      />
    </label>
    <p>
      Leave blank to clear the budget.<span id="resume-hint">
        The new amount applies when you resume.
      </span>
    </p>
    <div class="budget-actions">
      <button value="apply" class="primary">Apply</button><button
        value="cancel"
        formnovalidate
      >
        Cancel
      </button>
    </div>
  </form>
</dialog>
<dialog id="knowledge-view" aria-labelledby="knowledge-title">
  <div class="view-switch">
    <strong>Browse</strong><button
      class="close"
      id="close-knowledge"
      aria-label="Close"
    ></button>
  </div>
  <!-- svelte-ignore a11y_missing_content (populated from the active document before display) -->
  <h3 id="knowledge-title"></h3>
  <input
    class="control"
    type="search"
    id="browse-query"
    placeholder="Search this case"
    aria-label="Search this case"
  />
  <div id="browse-tabs" role="group" aria-label="Browse"></div>
  <div id="projection"></div>
</dialog>
<input type="file" id="archive" accept=".json" hidden />
