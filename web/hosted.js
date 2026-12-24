import { renderReference } from "./reference.ts";

const $ = (id) => document.getElementById(id);
export function hostedControls(api, t, refresh) {
  let config, local;
  const editing = new Set();
  const payers = ["openrouter", "exa"];
  const selected = () =>
    Object.fromEntries(
      payers.map((id) => [
        id,
        config.connected[id] && !$(id + "-guest").checked
          ? "personal"
          : "guest",
      ]),
    );
  function showKey(provider) {
    const replacing = editing.has(provider);
    const state = local[provider];
    const saved = state === "saved";
    $(provider + "-external").hidden = state !== "external";
    $(provider + "-connect").hidden = state !== "missing" && !replacing;
    $(provider + "-saved").hidden = !saved || replacing;
    $(provider + "-guest").closest("label").hidden = true;
    $(provider + "-hint").hidden = false;
    $("replace-" + provider).hidden = false;
    $("save-" + provider).textContent = t("Test and save");
    $("forget-" + provider).textContent = t("Remove key");
  }
  function update(details, localKeys) {
    if (localKeys) {
      local = localKeys;
      $("local-notice").hidden = false;
      for (const id of payers) showKey(id);
    }
    $("browse-averitec").hidden = !!details;
    if (!details) return;
    const changed = config?.email !== details.email;
    $("hosted-settings").hidden = false;
    $("beta").hidden = false;
    $("account-action").hidden = !details.accounts && !details.email;
    $("allowance").textContent =
      t("Free checks left today") +
      " " +
      details.usage.remaining +
      " / " +
      details.dailyCases;
    $("low-storage").hidden = !details.storageLow;
    $("account-action").textContent = t(details.email ? "Account" : "Sign in");
    $("show-tokens").hidden = true;
    $("hosted-sample").hidden = !details.benchmark;
    $("email-form").hidden = !details.accounts || !!details.email;
    $("signed-in").hidden = !details.email;
    $("account-name").textContent = details.email ?? "";
    for (const id of payers) {
      const saved = details.connected[id];
      if (changed || !config?.connected[id] || !saved)
        $(id + "-guest").checked = false;
      $(id + "-connect").hidden = saved;
      $(id + "-saved").hidden = !saved;
    }
    config = details;
    const funding = selected();
    $("guest-options").hidden =
      details.storageLow ||
      details.usage.sponsored ||
      !Object.values(funding).includes("guest");
    const summary = $("funding-summary");
    summary.hidden = !Object.values(funding).includes("personal");
    summary.textContent = [
      "OpenRouter · " +
        t(funding.openrouter === "personal" ? "My credits" : "Guest"),
      "Exa · " + t(funding.exa === "personal" ? "My credits" : "Guest"),
    ].join(" / ");
    $("funding-button").title = summary.textContent;
    $("guest-limits").textContent =
      "$" +
      details.caseUsd.toFixed(2) +
      " " +
      t("per guest investigation") +
      " · " +
      details.dailyCases +
      " " +
      t("per day") +
      " · " +
      t("One at a time");
  }
  function funding() {
    return config ? selected() : undefined;
  }
  function models(providers) {
    if (!config || selected().openrouter === "personal") return providers;
    return providers.map((p) => ({ ...p, models: config.guestModels }));
  }
  async function perform(button, work, message = $("provider-message")) {
    if (button) button.disabled = true;
    message.textContent = "";
    try {
      await work();
    } catch (e) {
      message.textContent = t(e.message);
    } finally {
      if (button) button.disabled = false;
    }
  }
  $("use-keys").onclick = $("funding-button").onclick = () =>
    $("settings-toggle").click();
  $("account-action").onclick = () => {
    $("funding-button").click();
    if (!config.email) $("account-email").focus();
  };
  $("email-form").onsubmit = (e) => {
    e.preventDefault();
    perform($("send-link"), async () => {
      await api("/api/email", { email: $("account-email").value });
      $("provider-message").textContent = t(
        "Check your email. Open the link in this browser within 15 minutes.",
      );
    });
  };
  $("sign-out").onclick = () =>
    perform($("sign-out"), async () => {
      await api("/api/sign-out", {});
      location.replace("/");
    });
  for (const provider of payers) {
    const input = $(provider + "-key");
    $("replace-" + provider).onclick = () => {
      editing.add(provider);
      showKey(provider);
      input.focus();
    };
    const form = $(provider + "-connect");
    const remove = $("forget-" + provider);
    const controls = [
      input,
      $("save-" + provider),
      $("replace-" + provider),
      remove,
    ];
    let pending;
    $("settings").addEventListener("close", () => pending?.abort());
    async function change(key) {
      if (input.disabled) return;
      if (local && key !== null) pending = new AbortController();
      input.value = "";
      for (const control of controls) control.disabled = true;
      form.setAttribute("aria-busy", "true");
      try {
        await perform(
          null,
          async () => {
            try {
              await api(
                "/api/keys",
                { provider, key },
                "POST",
                pending?.signal,
              );
            } catch (error) {
              if (pending?.signal.aborted) return;
              throw error;
            }
            editing.delete(provider);
            await refresh();
          },
          local ? $(provider + "-error") : undefined,
        );
      } finally {
        for (const control of controls) control.disabled = false;
        form.removeAttribute("aria-busy");
        pending = undefined;
      }
    }
    form.onsubmit = (event) => {
      event.preventDefault();
      change(input.value);
    };
    remove.onclick = () => change(null);
    $(provider + "-guest").onchange = () =>
      perform($(provider + "-guest"), refresh);
  }
  $("settings").addEventListener("close", () => {
    editing.clear();
    for (const provider of payers) {
      $(provider + "-key").value = "";
      $(provider + "-error").textContent = "";
      if (local) showKey(provider);
    }
    $("provider-message").textContent = "";
  });
  window.addEventListener("focus", () => {
    if (config)
      perform(
        null,
        $("settings").open
          ? refresh
          : async () => {
              const { hosted } = await api("/api/config");
              if (hosted)
                update({
                  ...config,
                  usage: hosted.usage,
                  storageLow: hosted.storageLow,
                });
            },
      );
  });
  return {
    funding,
    models,
    update,
    get signedIn() {
      return !!config?.email;
    },
    get enabled() {
      return !!config;
    },
    async boot() {
      if (location.hash.startsWith("#sign-in=")) {
        const token = location.hash.slice("#sign-in=".length);
        history.replaceState(null, "", "/");
        await api("/api/sign-in", { token });
      }
    },
  };
}

export function appendReference(container, state, api, t) {
  if (!state.sampleId || state.status !== "done" || state.readOnly) return;
  const section = document.createElement("details");
  const append = (tag, text, parent = section) => {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  };
  append("summary", t("Compare with AVeriTeC"));
  section.ontoggle = async () => {
    if (!section.open || section.childElementCount > 1) return;
    const status = append("p", t("Loading"));
    try {
      const reference = await api(
        "/api/cases/" + encodeURIComponent(state.id) + "/reference",
      );
      status.textContent = "Armillary · " + t(reference.actual);
      append("p", "AVeriTeC · " + t(reference.label));
      renderReference(section, reference, t);
      const link = append(
        "a",
        "AVeriTeC · Schlichtkrull et al. · CC BY-NC 4.0 ↗",
      );
      link.href = "https://fever.ai/dataset/averitec.html";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    } catch {
      status.textContent = t("Reference unavailable.");
    }
  };
  container.append(section);
}
