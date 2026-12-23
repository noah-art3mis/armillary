# Armillary

Follow a rumour back through the articles and messages that repeated it. Inspect the evidence for the claim itself. The two trails can end in different places.

[Choose how to use Armillary](docs/access.md), [set up your coding agent](docs/setup.md) or [open a saved investigation](https://simulacro.cv/armillary/).

## Try Armillary locally

Run `npm ci` and `npm start` with Node.js 24, then open the printed address. Try the fictional airport case without credentials or [connect a provider and investigate a claim](docs/local-investigator.md).

For the hosted beta, see the [Render setup and guest limits](docs/hosting.md).

## Try the embedded graph

Run the embedded graph in a local sample conversation with Node.js 24. No agent or account is required.

```bash
npm ci && npm run build && node checks/app-host.js
```

Open the URL printed in the terminal. Use **Next step** to walk through the fictional airport check, or **Finish** to jump to the report. Reload to view the saved case. Restart the command to reset it.

## Try the prototype

Requires Node.js 24. Run `npm ci` and `npm run dev`, then open the local address printed in the terminal. Run `npm test` for checks and `npm run build` to produce a standalone page in `dist/index.html`.

The prototype makes no live searches or model calls. Select **Trace evidence** to follow published checks of the Springfield rumour back to the main claim, and open any card to inspect its connections. Select **Open report** below the graph controls to read the findings. In the menu, **Download graph** exports a [JSON-LD file](docs/ontology.md) and **Submit source** lets you add text, links or images in the current tab.

## Investigate with your coding agent

With Node.js 24, run `node setup.js codex` or `node setup.js claude` from this checkout. See [setup](docs/setup.md) for installation details.

Open a new conversation in any directory and run `$armillary` in Codex or `/armillary` in Claude Code with a claim or public URL. Armillary opens a local link in your browser. Keep the graph beside your terminal to watch the investigation. Your agent uses its own search and reading tools, so its normal limits and charges apply.

Use `$armillary open <ID>` to view a saved investigation without new research, or `$armillary resume <ID>` to continue a paused one. The link works only while the local MCP server is running. Finished checks also save a standalone HTML page and JSON under `~/.armillary/replays/<ID>/`. The database at `~/.armillary/sessions.sqlite` stores the source, searches, quotations and report in plain text. Anyone with access to this server and the ID can read the case.

For `$armillary random AVeriTeC`, put the development JSON array at `~/.armillary/averitec-dev.json`. It returns a claim and case number while keeping gold answers out of the agent's context. Because it uses live search, later publications may affect the result.

## Check a live claim

Live checks require a signed-in Codex CLI with live search and structured output. Save the exact claim in a text file and put the strategy, evidence source and Codex model in a local JSON file.

```json
{"strategy":"primary-first","evidence":"live-web","model":"light"}
```

Use `primary-first` to start with the original record or `challenge-first` to look for counterevidence first.

Use the `light` preset for routine tests. It runs GPT-6 Luna at high effort, while the `heavy` preset runs GPT-6.3 Astra at low effort. The runner resolves the preset before starting Codex and saves the model and effort with the investigation. You can also specify an exact model ID and optional effort in a custom plan.

The agent calls the local `advance` tool to record each decision and load instructions for its next step. It can follow a citation, switch leads, defer a question or abandon it with a reason. Each step logs the triggering claim or URL, outcome, elapsed time and web calls, while token counts cover the whole run. The tool keeps only the current workflow in memory, and the runner saves the trace with the report.

A fact check can point to a recording without establishing what it shows. The graph distinguishes citations the agent recorded from search leads. Check the linked material before relying on the agent's interpretation.

```sh
node live/run.js live/plans/light.json "$DATA/claim.txt" "$DATA/new-run"
```

This sends the claim to Codex with web search enabled and counts against your plan, so use public material only. The output directory holds the plan, report, search log and measurements.

To choose the language for notes and the report, set `language` in the plan to a tag such as `pt-BR`. By default, the agent matches the claim’s language. Searches may use any language. Quotes stay in their original language.

Add an optional `source` object to the plan to link the report to the submitted material. Set `kind` to `text`, `url`, `image`, `video`, `audio` or `document`. Use `url` for the submitted item and `archiveUrl` for an archived copy. If only the claim text is available, the report shows it instead. The claim's origin is a separate finding.

A single agent checks its own draft without an independent reviewer, and any disputed or unverified statement holds the report for revision. A human still needs to verify quotations and judge whether the evidence is adequate.

## Watch an investigation

Run `npm run build`, then `node live/watch.js "$DATA/plan.json" "$DATA/claim.txt" "$DATA/new-run"`. Open the private local link from the terminal before pressing Enter there. Keep the terminal running – closing the browser leaves the run active.

The browser mirrors the searches Codex reports in the terminal, though some web actions have no visible details. Facts and source links appear once the structured report arrives. Open the **Investigation log** to see what the agent tried, why, and what it found. Select a numbered link to inspect its node.

Before searching, the agent restates the claim, records any stated time and place, and separates what can be checked. Facts learned later stay in the findings.

Reset returns you to the start screen. The agent keeps running, and saved investigations stay on disk.

Use `read_document` to save a public HTTPS document, and `follow_link` to open a link from a saved page. Downloads stop at 30 seconds or 20 MiB per document. The `documents` folder stores the original bytes alongside a record with the URL, capture time and SHA-256 digest. A matching quote proves only that the saved text contains the passage.

The runner saves each step as it happens. Open `notebook.txt` for the agent’s public notes and `events.jsonl` for timestamped events. Both survive an interrupted run.

The agent scores findings 1 for useful context, 2 for a necessary link or gap, and 3 for decisive evidence. Misses score 0 and stay out of the report.

## Offline replay

Each live run writes `investigation.json` to its output directory with the original claim, run settings, timed events, graph connections, report, citations and measurements. Failed runs keep their recorded steps and failure status.

To replay a run on another computer, copy the JSON file alongside `dist/replay.html`, open the HTML file in a browser, and load the run with **Open JSON**. Choose **Replay** from the menu to watch it at its original pace, and **Pause** to inspect a step. The viewer runs locally with no account or model calls, but source links still open the original websites.

**Share** embeds the investigation in the link itself. Anyone with the link can read the report and the investigation log. In **Share**, choose **Copy code** and paste it into another Armillary instance. You can also paste a replay link. Neither runs a new investigation.

Choose **Save JSON** from the menu to export a finished investigation. Review the claim, search queries, quotations and URLs before sharing. The file stores source excerpts, and the original pages can change or disappear after the run.

A recording can include a circulation date for a related account. `circulation.by` gives the date by which that account was documented, `circulation.description` identifies the version, and `circulation.url` links to the evidence. That date does not establish when the rumour began or when the alleged event happened.

## Measure a run

The harness records elapsed time, token counts when available, tool calls and repeated queries – identical wording after case and whitespace normalization. A search log cannot establish source independence, successful multi-hop reasoning, claim preservation, rumour origin or whether a conclusion follows from the evidence.

Grade a live run against a separate human annotation file that indexes each report fact starting at zero. Supply the expected verdict, relevant evidence URLs, independent source groups, successful multi-hop findings, origin accuracy, claim preservation and unsupported facts only where you can verify them, and leave missing judgments null. Add the verdict before human intervention to measure whether intervention helped.

```sh
node live/score.js "$DATA/new-run" "$DATA/annotations.json"
```

```json
{
  "expected": null,
  "relevant": [
    "https://example.org/log"
  ],
  "groups": [
    [
      "https://example.org/log"
    ]
  ],
  "multiHop": [
    0
  ],
  "originCorrect": null,
  "claimPreserved": true,
  "unsupported": [],
  "beforeIntervention": null
}
```

## The investigation we want to support

One investigator can pursue several claims, follow a lead across threads and stop when further work is unlikely to help. The fact-checker can redirect it from any node and has the final say. Tool results update the graph and investigation log together, and leaving pauses work until you choose to resume.

## Documentation

Read the [glossary](GLOSSARY.md), [design guide](DESIGN.md), [session specification](docs/session.md), [methodology](docs/methodology.md), [research notes](docs/research.md), [benchmarks](docs/benchmarks.md) and [architecture](docs/architecture.md). Contributors should also read [AGENTS.md](AGENTS.md) and [REVIEW.md](REVIEW.md).

## License

[MIT](LICENSE). The prototype uses D3 Force, Fraunces, IBM Plex Sans and IBM Plex Mono, each under its own license.
