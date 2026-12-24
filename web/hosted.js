import { publicCollection } from "./public-benchmarks.ts";
import { datasets, credits } from "./benchmarks.ts";
import { compareSample, sampleKey } from "./compare-sample.ts";
import { renderReference } from "./reference.ts";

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
    $("browse-averitec").hidden = false;
    $("benchmark-provider").hidden = !details;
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
  async function perform(button, work) {
    if (button) button.disabled = true;
    $("provider-message").textContent = "";
    try {
      await work();
    } catch (e) {
      $("provider-message").textContent = t(e.message);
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
    $(provider + "-connect").onsubmit = (e) => {
      e.preventDefault();
      if (input.disabled) return;
      const key = input.value;
      input.value = "";
      input.disabled = true;
      perform($("save-" + provider), async () => {
        try {
          await api("/api/keys", { provider, key });
          await refresh();
        } finally {
          input.disabled = false;
        }
      });
    };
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
    for (const provider of payers) $(provider + "-key").value = "";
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

export function appendReference(container, state, api, t, hosted) {
  const key = sampleKey(state.sampleId);
  const dataset = datasets.find((item) => item.id === key?.dataset);
  if (!dataset) return;
  if (!state.sampleId || state.status !== "done" || state.readOnly) return;
  const section = document.createElement("details");
  const append = (tag, text, parent = section) => {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  };
  const summary = append("summary", t("Compare with " + dataset.name));
  if (hosted)
    append(
      "small",
      " · " +
        t(
          dataset.id === "factck"
            ? "Downloads from GitHub"
            : "Downloads from Hugging Face",
        ),
      summary,
    );
  let pending;
  let ready = false;
  section.ontoggle = async () => {
    if (!section.open) {
      pending?.abort();
      return;
    }
    if (ready) return;
    const controller = new AbortController();
    pending = controller;
    const report = section.closest("dialog");
    function dismiss() {
      controller.abort();
      section.open = false;
    }
    report?.addEventListener("close", dismiss);
    section.replaceChildren(summary);
    const status = append("p", t("Loading"));
    try {
      const reference = await compareSample(state, async (name, id) =>
        hosted
          ? (await publicCollection(name, controller.signal)).references.get(id)
          : api("/api/" + name + "/" + id),
      );
      if (controller.signal.aborted) return;
      if (!reference) throw Error();
      status.textContent = "Armillary · " + t(reference.actual);
      append(
        "p",
        dataset.name +
          " · " +
          (reference.label ? t(reference.label) : t("No reference verdict")),
      );
      renderReference(section, reference, t);
      section.append(...credits(dataset));
      ready = true;
    } catch {
      status.textContent = t("Reference unavailable.");
    } finally {
      report?.removeEventListener("close", dismiss);
    }
  };
  container.append(section);
}
