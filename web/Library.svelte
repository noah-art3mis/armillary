<dialog id="benchmark" aria-labelledby="benchmark-title">
  <button id="close-benchmark" class="close" aria-label="Close"></button>
  <h3 id="benchmark-title">Benchmark cases</h3>
  <div id="benchmark-tip" role="tooltip" popover="manual"></div>
  <div id="benchmark-tabs" role="tablist" aria-label="Dataset"></div>
  <div id="benchmark-panel" role="tabpanel">
    <p id="benchmark-description">
      <span></span>
      <!-- svelte-ignore a11y_missing_attribute (URL follows the selected dataset) -->
      <a target="_blank" rel="noreferrer">Original benchmark</a>
      <a id="benchmark-licence" href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noreferrer" hidden>CC BY-NC 4.0</a>
    </p>
    <div class="benchmark-tools">
      <input
        class="control"
        id="benchmark-search"
        type="search"
        aria-label="Search claims or case IDs"
        placeholder="Search claims or case IDs"
      />
      <button class="control" id="benchmark-shuffle">Shuffle</button>
    </div>
    <div class="benchmark-meta">
      <span role="status" id="benchmark-count"></span>
      <label>
        <input type="checkbox" id="benchmark-details" checked /> Show benchmark details
      </label>
    </div>
    <div id="benchmark-list"></div>
  </div>
</dialog>
<dialog
  id="benchmark-reference"
  aria-labelledby="reference-label reference-claim"
>
  <div class="report-sheet">
    <!-- svelte-ignore a11y_autofocus (initial focus when the user opens this dialog) -->
    <button class="close" id="close-reference" aria-label="Close" autofocus
    ></button>
    <small id="reference-label">Full reference</small>
    <!-- svelte-ignore a11y_missing_content (populated from the active document before display) -->
    <h3 id="reference-claim"></h3>
    <small id="reference-id"></small>
    <div id="reference-body" aria-live="polite"></div>
    <div class="report-actions">
      <button class="control compact" id="dismiss-reference">Dismiss</button>
    </div>
  </div>
</dialog>
<dialog id="saved" aria-labelledby="saved-title">
  <div>
    <h3 id="saved-title">Saved investigations</h3>
    <button
      id="close-saved"
      aria-label="Close saved investigations"
      class="close"
    ></button>
  </div>
  <section id="backup" class="grid gap-3 mb-4 text-[14px]/[1.45] text-muted">
    <p id="guest-history">
      <strong>Keep a copy</strong>Guest access is tied to this browser. Clearing
      cookies or 30 days of inactivity ends access. Export cases you want to
      keep.
    </p>
    <div class="flex flex-wrap gap-2">
      <button id="export-all" class="control compact">Export all</button>
      <button
        id="import-case"
        class="control compact"
        aria-describedby="zip-help"
      >
        Import data
      </button>
    </div>
    <p id="zip-help" class="text-[13px]">
      Unzip the download and import a case.json file to reopen a case. Original
      files are stored separately in the ZIP.
    </p>
    <p role="alert" id="backup-error" class="empty:hidden text-accent"></p>
  </section>
  <p id="list-loading" role="status" hidden>Loading…</p>
  <p role="alert" id="list-error" class="empty:hidden text-accent"></p>
  <div id="cases"></div>
  <p id="empty">No saved investigations</p>
  <div
    id="delete-case"
    popover
    role="dialog"
    aria-labelledby="delete-title"
    aria-describedby="delete-description"
  >
    <h4 id="delete-title">Delete investigation</h4>
    <p id="delete-description">
      Permanently deletes this investigation and its stored files. External
      copies are not affected.
    </p>
    <div>
      <!-- svelte-ignore a11y_autofocus (initial focus when the user opens this dialog) -->
      <button
        class="control"
        popovertarget="delete-case"
        popovertargetaction="hide"
        autofocus
      >
        Cancel
      </button>
      <button class="control danger" id="confirm-delete">Delete</button>
    </div>
  </div>
</dialog>
