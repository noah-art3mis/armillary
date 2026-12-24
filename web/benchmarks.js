import { $, button, node } from "./dom.js";
import { renderReference } from "./reference.js";
import { icon } from "./icons.js";
import { showTooltip } from "./costs.js";
export function benchmarks({ api, t, operation, revision, intake }) {
  const comparisonColumns = [
    ["speaker", "Speaker"],
    ["reportingSource", "Reporting source"],
    ["location", "Location"],
    ["types", "Claim type"],
    ["strategies", "Checking strategy"],
    ["answerTypes", "Answer types"],
    ["formats", "Source formats"],
    ["reannotation", "Required reannotation"],
  ];
  const benchmark = $("benchmark");
  const datasets = [
    {
      id: "averitec",
      name: "AVeriTeC",
      columns: comparisonColumns,
      url: "https://fever.ai/dataset/averitec.html",
      description:
        "Claims with questions, answers and web sources explaining each verdict (dev set only).",
    },
    {
      id: "druid",
      name: "DRUID",
      columns: [
        ["claimant", "Claimant or subject"],
        ["passages", "Passages"],
        ["sources", "Sources"],
        ["earliest", "Earliest evidence"],
        ["latest", "Latest evidence"],
      ],
      url: "https://huggingface.co/datasets/copenlu/druid",
      description:
        "Evidence passages annotated for relevance and whether they support or contradict a claim (single split).",
    },
    {
      id: "multifc-dev",
      name: "MultiFC",
      columns: [
        ["linkHost", "Link host"],
        ["speaker", "Speaker"],
        ["checker", "Fact-checker"],
        ["categories", "Categories"],
        ["published", "Fact-check date"],
      ],
      url: "https://huggingface.co/datasets/pszemraj/multi_fc",
      description:
        "Claims from multiple fact-checking publishers, each with its own rating system (dev set only).",
    },
  ];
  let selectedDataset = datasets[0];
  const datasetTabs = datasets.map((dataset, index) => {
    const tab = node("button", dataset.name);
    tab.id = "tab-" + dataset.id;
    tab.className = "dataset-tab";
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", "benchmark-panel");
    tab.onclick = () => {
      if (dataset === selectedDataset) return;
      selectedDataset = dataset;
      loadCases();
    };
    tab.onkeydown = (event) => {
      const last = datasetTabs.length - 1;
      const next = {
        ArrowLeft: index === 0 ? last : index - 1,
        ArrowRight: index === last ? 0 : index + 1,
        Home: 0,
        End: last,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      datasetTabs[next].focus();
      datasetTabs[next].click();
    };
    $("benchmark-tabs").append(tab);
    return tab;
  });
  const resizeCases = new ResizeObserver(() => {
    if (benchmark.open) $("benchmark-list").onscroll?.();
  });
  benchmark.onclose = () => resizeCases.disconnect();
  $("close-benchmark").onclick = () => benchmark.close();
  $("hosted-sample").onclick = () => {
    $("menu").hidePopover();
    if (intake.submitting) return;
    const owner = revision();
    operation($("hosted-sample"), async () => {
      const item = await api("/api/averitec");
      if (owner === revision()) await intake.openSample(item);
    });
  };
  $("browse-averitec").onclick = () => {
    $("menu").hidePopover();
    if (intake.submitting) return;
    benchmark.showModal();
    loadCases();
  };
  async function loadCases() {
    const { id: dataset, description, url, columns } = selectedDataset;
    datasetTabs.forEach((tab, index) => {
      const selected = datasets[index] === selectedDataset;
      tab.tabIndex = selected ? 0 : -1;
      tab.setAttribute("aria-selected", String(selected));
      if (selected)
        $("benchmark-panel").setAttribute("aria-labelledby", tab.id);
    });
    $("benchmark-description").querySelector("span").textContent =
      t(description);
    $("benchmark-description").querySelector("a").href = url;

    const list = $("benchmark-list"),
      search = $("benchmark-search"),
      shuffle = $("benchmark-shuffle"),
      count = $("benchmark-count");
    const table = node("table"),
      header = table.createTHead(),
      titles = header.insertRow();
    table.dataset.benchmark = dataset;
    table.setAttribute("aria-labelledby", "tab-" + dataset);
    for (const title of [
      "Claim",
      ...columns.map(([, label]) => label),
      "Options",
    ]) {
      const th = node("th", t(title));
      th.scope = "col";
      titles.append(th);
    }
    list.replaceChildren(table);
    search.value = "";
    search.oninput = shuffle.onclick = null;
    shuffle.disabled = true;
    count.textContent = t("Loading…");
    list.onscroll = null;
    resizeCases.disconnect();
    const active = () => benchmark.open && search.oninput === filter;
    let cases;
    const rows = new Map();
    function filter() {
      hideTip();
      const query = search.value.trim().toLowerCase();
      const matches = [];
      cases.forEach((item, index) => {
        if ((item.id + " " + item.claim).toLowerCase().includes(query))
          matches.push(index);
      });
      count.textContent = matches.length
        ? matches.length + " / " + cases.length
        : t("No matching cases");
      shuffle.disabled = matches.length < 2;
      shuffle.onclick = () => {
        // Shuffle only matching positions, always leading with a different case.
        for (let i = 0; i < matches.length - 1; i++) {
          const start = i === 0 ? 1 : i;
          const j =
            start + Math.floor(Math.random() * (matches.length - start));
          const a = matches[i],
            b = matches[j];
          [cases[a], cases[b]] = [cases[b], cases[a]];
        }
        filter();
      };
      table.replaceChildren(header);
      table.hidden = !matches.length;
      list.scrollTop = 0;
      let index = 0;
      function fill() {
        while (
          index < matches.length &&
          list.scrollHeight <= list.scrollTop + list.clientHeight + 1
        ) {
          const item = cases[matches[index++]];
          if (!rows.has(item)) rows.set(item, caseRow(item, dataset, columns));
          table.append(rows.get(item));
        }
      }
      list.onscroll = fill;
      resizeCases.observe(list);
      resizeCases.observe(table);
      fill();
    }
    search.oninput = filter;
    search.disabled = true;
    try {
      cases = await api("/api/" + dataset);
      if (!active()) return;
      search.disabled = false;

      filter();
    } catch (e) {
      if (!active()) return;
      list.textContent = t(e.message);
      count.textContent = "";
    }
  }

  const referenceDialog = $("benchmark-reference");
  $("dismiss-reference").onclick = $("close-reference").onclick = () =>
    referenceDialog.close();
  async function openReference(item, dataset) {
    const content = node("div");
    $("reference-body").replaceChildren(content);
    $("reference-claim").textContent = item.claim;
    $("reference-id").textContent = [item.id, item.date]
      .filter(Boolean)
      .join(" · ");
    content.textContent = t("Loading…");
    referenceDialog.showModal();
    referenceDialog.querySelector(".report-sheet").scrollTop = 0;
    try {
      const id = encodeURIComponent(item.id.slice(dataset.length + 1));
      const data = await api("/api/" + dataset + "/" + id);
      if (data.claim !== item.claim) throw Error();
      content.replaceChildren(
        node("strong", data.label ?? t("No reference verdict")),
      );
      renderReference(content, data, t);
    } catch {
      content.textContent = t(
        dataset === "averitec"
          ? "Reference unavailable. Save the full development set as ~/.armillary/averitec-reference.json."
          : "Dataset unavailable",
      );
    }
  }

  const tip = $("benchmark-tip");
  function hideTip() {
    tip.hidePopover();
  }
  $("benchmark-list").addEventListener("scroll", hideTip);
  window.addEventListener("resize", hideTip);
  benchmark.addEventListener("close", hideTip);
  referenceDialog.addEventListener("close", hideTip);
  benchmark.addEventListener("cancel", (event) => {
    if (tip.matches(":popover-open")) {
      event.preventDefault();
      hideTip();
    }
  });
  function option(label, description, glyph, action) {
    const title = t(label);
    const control = button("", () => {
      hideTip();
      action();
    });
    control.setAttribute("aria-label", title);
    control.innerHTML = icon(glyph);
    control.append(node("span", title));
    function show() {
      tip.replaceChildren(node("strong", title), node("div", t(description)));
      showTooltip(control, tip);
    }
    control.onpointerenter = (e) => {
      if (e.pointerType !== "touch") show();
    };
    control.onpointerleave = control.onblur = hideTip;
    control.onfocus = show;
    control.setAttribute("aria-description", t(description));
    return control;
  }

  function caseRow(item, dataset, columns) {
    const group = node("tbody"),
      row = group.insertRow(),
      claim = row.insertCell();
    claim.append(
      node(
        "small",
        [item.id, item.date || t("No date cutoff")].filter(Boolean).join(" · "),
      ),
      node("p", item.claim),
    );
    for (const [key, label] of columns) {
      const td = row.insertCell(),
        value = item.metadata?.[key];
      td.dataset.label = t(label);
      if (
        key === "categories" &&
        value?.startsWith("['") &&
        value.endsWith("']")
      ) {
        td.textContent = value.slice(2, -2).split("', '").join(", ");
      } else if (Array.isArray(value) && value.length) {
        for (const text of value) td.append(node("div", text));
      } else
        td.textContent =
          typeof value === "boolean"
            ? t(value ? "Yes" : "No")
            : value === "" || value == null || Array.isArray(value)
              ? "–"
              : value;
    }
    const options = row.insertCell();
    options.className = "case-options";
    const use = option(
      "Use as example",
      "Load this example without starting an investigation.",
      "correction",
      () => intake.openSample(item),
    );
    const full = option(
      "Full reference",
      "View the original verdict and supporting material.",
      "report",
      () => openReference(item, dataset),
    );
    full.setAttribute("aria-haspopup", "dialog");
    options.append(use, full);
    row.onclick = (event) => {
      if (event.target.closest("button")) return;
      const selection = window.getSelection();
      if (
        selection &&
        !selection.isCollapsed &&
        selection.containsNode(row, true)
      )
        return;
      full.focus({ preventScroll: true });
      full.click();
    };
    return group;
  }
}
