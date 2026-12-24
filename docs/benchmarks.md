# What an evidence trail can show

Use [AVeriTeC](https://fever.ai/dataset/averitec.html) to inspect how answers bear on a verdict and [FEVER](https://fever.ai/dataset/fever.html) to compare alternative sets of supporting or refuting passages. Both publish human annotations, and neither records a model’s reasoning, the order of searches or who repeated a rumour from whom.

## AVeriTeC

In the [training and development files](https://huggingface.co/chenxwh/AVeriTeC/tree/main/data), follow each `claim` through `questions[].answers[]` to the answer’s `source_url` or `cached_source_url` where available, and read `justification` alongside the verdict in `label`. Check the source before quoting an answer, because the [schema](https://fever.ai/dataset/averitec.html) allows paraphrases, yes-or-no answers and unanswered questions.

Treat `claim_date` as an estimate of when the claim first appeared – the [published example](https://fever.ai/dataset/averitec.html) covers 2014 events, a 2020 claim and a 2023 archive capture. The `location_ISO_code` field gives a place relevant to the claim. Leave source publication dates and event coordinates unknown unless independently verified.

The [release](https://huggingface.co/chenxwh/AVeriTeC/tree/main/data) uses [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). For non-commercial reuse, credit the creators, link the licence and identify changes.

## FEVER

In [labelled FEVER records](https://fever.ai/dataset/fever.html), preserve each group in `evidence` – one group may need several sentences together, and another may establish the same verdict alone. Resolve page and sentence identifiers against the June 2017 Wikipedia snapshot. Both identifiers are null for `NOT ENOUGH INFO`.

The snapshot date describes the corpus, and the records supply no event dates or coordinates.

The [FEVER licence](https://fever.ai/download/fever/license.html) follows the applicable Wikipedia article terms, with CC BY-SA 3.0 where those terms are unavailable.

## Run a benchmark

Keep datasets, answers and predictions outside the checkout. From the repository root, export blind cases from the [AVeriTeC development set](https://huggingface.co/chenxwh/AVeriTeC/resolve/main/data/dev.json) or the [FEVER development set](https://fever.ai/download/fever/shared_task_dev.jsonl).

```sh
node bench/grade.ts averitec "$DATA/dev.json" > "$DATA/tasks.jsonl"
node bench/grade.ts fever "$DATA/fever.jsonl" > "$DATA/fever-tasks.jsonl"
```

## Compare open and closed book

Run both modes on the same investigator, model settings and blind AVeriTeC cases (FEVER supports scoring only). Closed book gives only the claim, date and country – the investigator can propose a verdict from memory and must leave citations empty. Open book adds search over a frozen collection you select and requires a retrieved quotation for every verdict except Not Enough Evidence.

Run the pair from the repository root with an executable driver for your agent host and a fresh output directory. The driver receives the MCP server command and its arguments as separate command-line arguments. It must start a clean host session with that server alone, ask the agent to check the case and submit its verdict, and exit successfully. Keep the driver and output directory outside the agent's reach, and disable web, shell, file access, shared memory and all other tools – the harness cannot enforce host isolation or remove prior model knowledge.

To use the included Ollama driver, start Ollama locally with a tool-capable model installed, then set `ARMILLARY_MODEL` to its local name and `DRIVER` to `"$PWD/bench/ollama.ts"`. The driver connects to `127.0.0.1` on Ollama's default port – set `ARMILLARY_PORT` if Ollama uses another port. For offline runs, choose a local model and disable cloud access. Each trial starts with a fresh conversation.

```sh
node bench/pair.ts "$DATA/tasks.jsonl" "$DATA/corpus.sqlite" "$DATA/run" "$DRIVER"
node bench/grade.ts averitec "$DATA/dev.json" "$DATA/run/predictions.json"
```

Supply the collection as a JSON array of snapshots or a SQLite file ending in `.sqlite` with a `documents` table. Each entry needs a unique string id, original url, text preserved at capture, country relevant to the evidence, and verified published and captured dates in `YYYY-MM-DD` format. Exclude fact-checks and derived answers – the server trusts this metadata. Search matches literal text within the same country and requires publication and capture before the estimated claim day. Cases without a country are listed as skipped in the paired run.

For a single case, save one task line as `case.json` and use one of these MCP commands with a fresh output path.

```sh
node bench/server.ts closed "$DATA/case.json" "$DATA/closed.json"
node bench/server.ts open "$DATA/case.json" "$DATA/open.json" "$DATA/corpus.sqlite"
```

Compare verdict accuracy on matched cases – only open book has evidence scores. Check where search corrected a wrong answer and where it led the investigator away from a correct one. Keep the answer key with the grader until both runs finish.

```sh
node bench/grade.ts fever "$DATA/fever.jsonl" "$DATA/fever-predictions.json"
```

FEVER predictions are a JSON array with id (`fever-` followed by the dataset ID), label and evidence pairs of page name and sentence number. A complete match covers an entire alternative group. For AVeriTeC, each reference question is flagged for matching wording, source URL, answer at that URL and all three together. These diagnostics can miss equivalent wording and alternative sources, and do not reproduce the official leaderboard metric.

The ordinary investigator can load the [four Veritrace examples](https://github.com/noah-art3mis/veritrace/blob/6e139c4/components/workbench.tsx) with `list_examples` – these are unverified inputs with no benchmark labels.

## Trace a course schedule across documents

### Conclusions – 22 December 2026

The fictional case separates finding a schedule from reading all its tabs. A scripted client retrieved and cited all three sections through the HTML views, while the reader missed the link inside the PDF, the embedded frame and the workbook text. Because the script knows the route and expected answers, it checks the tools and grader. No model was tested.

### Run offline

Run the fixture with a fresh output directory. The test deliberately attempts an unauthorized shortcut to verify that the server rejects it, so expect that failure in the trace.

```sh
ARMILLARY_FIXTURE_RUN="$DATA/probe" npx vitest run bench/document.test.ts
node bench/document-grade.ts "$DATA/probe"
```

For a blind trial, use the isolated driver described above and expose only this MCP server – keep the repository, answer key, output directory and other tools out of reach. The server provides the question, literal search over entry pages, document reading, link following, optional checkpoints and final submission.

```sh
"$DRIVER" node bench/document.ts frozen "$DATA/run"
node bench/document-grade.ts "$DATA/run"
```

### Run with public documents

```sh
"$DRIVER" node bench/document.ts live "$DATA/live-run" "$DATA/case.json"
node bench/document-grade.ts "$DATA/live-run" "$DATA/key.json"
```

Use `bench/schedule/case.json` and `bench/schedule/key.json` as templates, and keep real cases and captures outside the repository. Live mode searches a supplied index of starting pages, then fetches public HTTPS documents through the ordinary reader. The exclusive cutoff filters only the index, and pages can change after indexing, so date the key and compare each captured version with it before interpreting a miss.

### Read the results

Each section is identified by track, code and teacher. The grader matches spelling exactly and preserves repeated sections. An exact answer also requires the requested term and status. **Retrieved** counts reference passages in opened pages, while **grounded** counts correct sections with the expected URL, sheet and row plus a matching quotation – so a correct guess can score zero grounded sections.

Inspect `trace.jsonl` for searches, failed calls, repeated reads and the paths to each source. **Recovery** records a grounded section first reached after an unreadable document. **Checkpoints** compare the first tentative schedule with the final answer (without a checkpoint, revision remains unknown). **Link probes** return `null` for any page the investigator never opened.

## Browse benchmark cases

Open Advanced → Benchmark cases to search by claim or ID, shuffle the results or choose **Use as example** to load a claim without submitting it. The AVeriTeC and MultiFC tabs use only the development sets. DRUID has a single split. Only **Full reference** reveals the publisher’s answer and evidence. Submitting a dated case passes its date to the investigator and includes Exa results only through that day in UTC. Undated cases have no automatic cutoff, and editing the claim removes the benchmark date.

## Install FACTCK.BR

Save [FACTCKBR.tsv](https://raw.githubusercontent.com/jghm-f/FACTCK.BR/57e25d742ea14cb912069d3f6e9a0333477bc9c3/FACTCKBR.tsv) to a local directory and run `node bench/collections.ts DIRECTORY ~/.armillary factck`. The importer skips empty claims and assigns each case its original 1-based data row number as the ID. Full reference shows the publisher’s rating, explanation and link when available. Because dates reflect when the fact-check was published, selecting a case leaves the claim date and search cutoff unset.

## Install DRUID and MultiFC

Download [DRUID](https://huggingface.co/datasets/copenlu/druid) as `druid.tsv` and [MultiFC](https://huggingface.co/datasets/pszemraj/multi_fc) as `dev.csv`, `train.csv` and `test.csv` into the same directory outside the checkout, then run `node bench/collections.ts DIRECTORY` to index them in `~/.armillary/benchmarks.sqlite`.

If you indexed these datasets before the comparison tables were added, rerun the same command to populate the new columns.

DRUID groups passages by claim. Relevance marks whether a passage bears on the claim and stance marks how, unlike the investigator’s split between context and central evidence. BorderLines puts reference answers in the verdict field, while other claims use True, False or Half True. DRUID dates may be fact-check publication dates.

MultiFC’s **Link host** shows the domain in the fact-check URL, which may belong to an archive. Relative URLs have no domain and show a dash. MultiFC keeps each publisher’s labels, and test cases have no reference verdict. The importer skips blank claims and uses only unambiguous ISO dates in the claim date field (`climate` in this release), never substituting the fact-check publication date.

## Score a saved investigation

Run `node bench/ev2r.ts CASE.json REFERENCE.json INDEX --ollama MODEL` to compare passages cited by the latest active report against reference evidence, where `REFERENCE.json` is a full AVeriTeC development file and `INDEX` is zero-based. Save the JSON output and replace `--ollama MODEL` with `--replay RESULT.json` to rescore the same evidence offline. Precision measures how many facts in the cited passages the reference supports, so extra accurate context can lower it. Recall measures how many reference facts those passages cover. This diagnostic uses the Ev2R method with a local judge and does not reproduce the official leaderboard.

## Run a historical investigation

Run `node --env-file-if-exists=.env bench/historical.ts DEV.json INDEX NEW_DIRECTORY MODEL USD` from the repository root with OpenRouter and Exa credentials. This spends money. `MODEL` is an OpenRouter model ID and `USD` is a budget in US dollars, though the last call can exceed it. The runner requires a dated AVeriTeC claim, hides the reference and saves `result.json` in `NEW_DIRECTORY`, a new directory outside the checkout.

## Check a report against reference questions

Run `node bench/investigation.ts CASE.json REFERENCE.json INDEX [ANNOTATIONS.json]` to compare a saved case with a labelled AVeriTeC development row (`INDEX` is zero-based). The output lists blocked drafts, verdict changes, new citations, costs and token use. To assess the current report, set `report` to its ID in `ANNOTATIONS.json`. Optional fields include `scope` (boolean), `questions` (an array of arrays of cited observation IDs, one array per reference question in order), `supported` (an object mapping each cited finding ID to a boolean) and `ignoredGaps` (an array of gap IDs). Unrated measures stay `null`.
