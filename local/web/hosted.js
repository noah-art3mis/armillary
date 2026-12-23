import { sourceLink } from "./events.js";
const $ = (id) => document.getElementById(id);
export function hostedControls(api, t, refresh) {
  let config;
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
  function update(details) {
    if (!details) return;
    const changed = config?.email !== details.email;
    $("hosted-settings").hidden = $("hosted-actions").hidden = false;
    $("beta").hidden = $("feedback").hidden = false;
    $("account-action").hidden = !details.accounts && !details.email;
    $("allowance").textContent =
      t("Guest checks left") +
      " " +
      details.usage.remaining +
      " / " +
      details.dailyCases;
    $("low-storage").hidden = !details.storageLow;
    $("account-action").textContent = t(details.email ? "Account" : "Sign in");
    $("show-tokens").hidden = true;
    $("random-averitec").hidden = !details.benchmark;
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
    $("funding-button").textContent = [
      "OpenRouter · " +
        t(funding.openrouter === "personal" ? "My credits" : "Guest"),
      "Exa · " + t(funding.exa === "personal" ? "My credits" : "Guest"),
    ].join("     /     ");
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
  async function perform(button, work) {
    button.disabled = true;
    $("provider-message").textContent = "";
    try {
      await work();
    } catch (e) {
      $("provider-message").textContent = t(e.message);
    } finally {
      button.disabled = false;
    }
  }
  $("try-airport").onclick = () => $("airport").click();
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
  $("connect-router").onclick = () =>
    perform($("connect-router"), async () => {
      const tab = window.open("about:blank", "_blank");
      if (tab) tab.opener = null;
      try {
        const { url } = await api("/api/router", {});
        if (!tab) return location.assign(url);
        tab.location.replace(url);
      } catch (error) {
        tab?.close();
        throw error;
      }
      $("provider-message").textContent = t(
        "Finish connecting in the new tab, then return here.",
      );
    });
  $("exa-connect").onsubmit = (e) => {
    e.preventDefault();
    perform($("save-exa"), async () => {
      await api("/api/keys", { provider: "exa", key: $("exa-key").value });
      $("exa-key").value = "";
      await refresh();
    });
  };
  for (const provider of payers) {
    const button = $("forget-" + provider);
    button.onclick = () =>
      perform(button, async () => {
        await api("/api/keys", { provider, key: null });
        await refresh();
      });
    $(provider + "-guest").onchange = () =>
      perform($(provider + "-guest"), refresh);
  }
  $("settings").addEventListener("close", () => {
    $("exa-key").value = "";
    $("provider-message").textContent = "";
  });
  window.addEventListener("focus", () => {
    if (config)
      perform(
        $("connect-router"),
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
    get enabled() {
      return !!config;
    },
    async boot() {
      if (location.hash.startsWith("#sign-in=")) {
        const token = location.hash.slice("#sign-in=".length);
        history.replaceState(null, "", "/");
        await api("/api/sign-in", { token });
      }
      if (location.hash === "#connection-error") {
        history.replaceState(null, "", "/");
        throw Error("Connect OpenRouter again.");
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
      if (reference.justification) append("p", reference.justification);
      for (const q of reference.questions ?? []) {
        append("h5", q.question);
        for (const answer of q.answers ?? []) {
          const line = append("p", answer.answer);
          const url = sourceLink(answer.source_url);
          if (url) {
            const a = append("a", " " + t("Source") + " ↗", line);
            a.href = url;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
          }
        }
      }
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
