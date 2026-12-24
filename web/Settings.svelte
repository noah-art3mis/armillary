<dialog id="settings" aria-labelledby="settings-title">
  <h3 id="settings-title">Settings</h3>
  <button id="close-settings" class="close" aria-label="Close settings"
  ></button>
  <div id="local-connections"></div>
  <div class="local-only" id="local-cost">
    <span id="cost-text">
      Local checks use your OpenRouter and Exa credits. Free daily checks are
      only available in the hosted app.
    </span>
    <button
      type="button"
      class="text-action"
      id="key-privacy"
      aria-haspopup="dialog"
    >
      Privacy
    </button>
  </div>
  <div id="settings-fields">
    <h4 class="local-only">New investigations</h4>
    <p id="guest-start">
      Start with guest credits. You only need API keys to use your own credits.
    </p>
    <section>
      <strong>Model provider</strong>
      <label class="local-only" for="provider">Model</label>
      <p id="model-info">
        OpenRouter provides the AI model that analyzes the evidence.
      </p>
      <!-- svelte-ignore a11y_consider_explicit_label (label supplied by the controller before display) -->
      <button
        type="button"
        class="control"
        id="provider"
        aria-describedby="model-info"
        aria-haspopup="dialog"
        aria-controls="models"
      >
        <span></span>
      </button>
      <p id="access"></p>
      <form id="openrouter-connect" hidden>
        <div>
          <input
            id="openrouter-key"
            type="password"
            required
            class="control compact"
            placeholder="OpenRouter API key"
            aria-label="OpenRouter API key"
            autocomplete="off"
          /><button class="control compact" id="save-openrouter">
            Save key
          </button>
        </div>
      </form>
      <div id="openrouter-saved" hidden>
        <label>
          <input type="checkbox" id="openrouter-guest" /> Use guest credits
        </label><button class="control compact" id="forget-openrouter">
          Disconnect
        </button>
      </div>
    </section>
    <section>
      <strong>Search provider</strong>
      <p id="search-info">
        Exa searches the web for sources to check the claim.
      </p>
      <!-- svelte-ignore a11y_consider_explicit_label (label supplied by the controller before display) -->
      <button
        aria-describedby="search-info"
        type="button"
        id="search-provider"
        class="control search-picker"
        aria-haspopup="dialog"
        aria-controls="search-providers"
      >
        <span></span>
      </button>
      <form id="exa-connect" hidden>
        <div>
          <input
            id="exa-key"
            type="password"
            required
            class="control compact"
            placeholder="Exa API key"
            aria-label="Exa API key"
            autocomplete="off"
          /><button class="control compact" id="save-exa">Save key</button>
        </div>
      </form>
      <div id="exa-saved" hidden>
        <label>
          <input type="checkbox" id="exa-guest" /> Use guest credits
        </label><button class="control compact" id="forget-exa">
          Disconnect
        </button>
      </div>
    </section>
    <section id="budget-field">
      <label for="budget">Budget per investigation (USD)</label>
      <input
        class="control compact"
        id="budget"
        type="number"
        min="0"
        step="any"
        placeholder="Optional"
      />
    </section>
    <p class="local-only" id="budget-help">
      Leave blank for no local limit. The investigation pauses when reported
      costs reach this amount. The last request may exceed it.
    </p>
    <p id="provider-message" role="status"></p>
    <section id="hosted-settings" hidden>
      <strong>Guest credits</strong>
      <p id="guest-limits"></p>
      <p>People on the same network share the daily limit.</p>
      <p>
        Your credit choice applies to new investigations. Saved cases keep their
        original setting.
      </p>
    </section>
    <form id="email-form" hidden>
      <label for="account-email">Sign in by email</label>
      <p>Guest cases and keys stay separate from your account.</p>
      <div>
        <input
          id="account-email"
          type="email"
          required
          autocomplete="email"
          placeholder="Email"
          class="control compact"
        /><button class="control compact primary" id="send-link">
          Send link
        </button>
      </div>
    </form>
    <div id="signed-in" hidden>
      <span id="account-name" class="wrap-anywhere"></span><button
        class="control compact"
        id="sign-out"
      >
        Sign out
      </button>
    </div>
  </div>
  <p class="hint">
    Live checks send submitted material to the configured providers. The budget
    pauses work after costs are reported. A final call can take spending over
    budget.
  </p>
</dialog>
<dialog
  id="search-providers"
  class="provider-picker"
  aria-labelledby="search-providers-title"
>
  <h3 id="search-providers-title">Choose a search provider</h3>
  <button type="button" class="close" aria-label="Close"></button>
  <table>
    <thead>
      <tr>
        <th>Search provider</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody></tbody>
  </table>
  <footer hidden>
    <p>Add an Exa key in Settings to enable web search.</p>
  </footer>
</dialog>
<dialog id="models" class="provider-picker" aria-labelledby="models-title">
  <h3 id="models-title">Choose a model</h3>
  <button type="button" class="close" aria-label="Close models"></button>
  <table>
    <thead>
      <tr>
        <th>Model</th>
        <th>AA Index</th>
        <th>Input</th>
        <th>Output</th>
        <th>Cached</th>
        <th>Example</th>
      </tr>
    </thead>
    <tbody></tbody>
  </table>
  <footer>
    <p>
      <a
        href="https://artificialanalysis.ai/models/"
        target="_blank"
        rel="noreferrer"
      >
        Artificial Analysis Intelligence Index v5.1
      </a>
      · Max reasoning · Higher is better
    </p>
    <p>OpenRouter · USD per million tokens · 22 Dec 2026</p>
    <p>
      ★ Recommended. The example uses 100,000 uncached input and 10,000 output
      tokens. Rates can vary by time and context length. Search costs extra.
    </p>
  </footer>
</dialog>
<dialog id="privacy" aria-labelledby="privacy-title">
  <h3 id="privacy-title">Privacy</h3>
  <button id="close-privacy" class="close" aria-label="Close privacy notice"
  ></button>
  <div id="local-privacy" hidden>
    <p>
      Your keys, cases and uploads are stored unencrypted on this computer.
      Anyone with access to the library can read them.
    </p>
    <p>
      Verifying your OpenRouter key checks your account without running a model.
      Verifying your Exa key runs a search that may cost money.
    </p>
  </div>
  <div id="guest-privacy" hidden>
    <p>When you browse benchmark cases or compare a report, your browser downloads FACTCK.BR from GitHub and other datasets from Hugging Face. The host you download from sees your IP address. Your browser filters cases locally.</p>
    <p>
      We use a cookie for access and a daily hash of your IP address to limit
      guest use. Saved provider keys are encrypted on the server.
    </p>
    <p>
      The server stores your cases, uploads and captured pages. Service
      operators can access them. After 30 days of inactivity, Armillary deletes
      your guest investigations, uploads and saved keys. Data saved to an
      account is unaffected.
    </p>
  </div>
  <p>
    Live checks can send your text, files and evidence to OpenRouter and its
    model providers, and searches and URLs to Exa. Avoid sensitive material.
  </p>
</dialog>
