<div class="toolbar" hidden id="case-status">
  <div class="case-heading">
    <div id="status" role="status" class="case"></div>
  </div>
  <div popover="manual" id="cost-details" role="tooltip"></div>
  <button id="change-budget" hidden>Budget</button><button id="run">
    Pause
  </button>
  <input
    id="position"
    type="range"
    min="0"
    aria-label="Replay step"
    hidden
  /><label hidden id="speed-field" class="select-field">
    <select aria-label="Replay speed" id="speed" class="control compact">
      <option value="1">1×</option>
      <option value="2">2×</option>
      <option value="4">4×</option>
      <option value="8">8×</option>
      <option value="16">16×</option>
    </select>
  </label><button id="play">Replay</button><button
    id="end"
    hidden
    title="End replay"
    aria-label="End replay"
  ></button>
</div>
