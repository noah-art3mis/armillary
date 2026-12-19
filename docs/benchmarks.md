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
node bench/grade.js averitec "$DATA/dev.json" > "$DATA/tasks.jsonl"
node bench/grade.js fever "$DATA/fever.jsonl" > "$DATA/fever-tasks.jsonl"
```

## Compare open and closed book

Run both modes on the same investigator, model settings and blind AVeriTeC cases (FEVER supports scoring only). Closed book gives only the claim, date and country – the investigator can propose a verdict from memory and must leave citations empty. Open book adds search over a frozen collection you select and requires a retrieved quotation for every verdict except Not Enough Evidence.

Run the pair from the repository root with an executable driver for your agent host and a fresh output directory. The driver receives the MCP server command and its arguments as separate command-line arguments. It must start a clean host session with that server alone, ask the agent to check the case and submit its verdict, and exit successfully. Keep the driver and output directory outside the agent's reach, and disable web, shell, file access, shared memory and all other tools – the harness cannot enforce host isolation or remove prior model knowledge.

To use the included Ollama driver, start Ollama locally with a tool-capable model installed, then set `ARMILLARY_MODEL` to its local name and `DRIVER` to `"$PWD/bench/ollama.js"`. The driver connects to `127.0.0.1` on Ollama's default port – set `ARMILLARY_PORT` if Ollama uses another port. For offline runs, choose a local model and disable cloud access. Each trial starts with a fresh conversation.

```sh
node bench/pair.js "$DATA/tasks.jsonl" "$DATA/corpus.sqlite" "$DATA/run" "$DRIVER"
node bench/grade.js averitec "$DATA/dev.json" "$DATA/run/predictions.json"
```

Supply the collection as a JSON array of snapshots or a SQLite file ending in `.sqlite` with a `documents` table. Each entry needs a unique string id, original url, text preserved at capture, country relevant to the evidence, and verified published and captured dates in `YYYY-MM-DD` format. Exclude fact-checks and derived answers – the server trusts this metadata. Search matches literal text within the same country and requires publication and capture before the estimated claim day. Cases without a country are listed as skipped in the paired run.

For a single case, save one task line as `case.json` and use one of these MCP commands with a fresh output path.

```sh
node bench/server.js closed "$DATA/case.json" "$DATA/closed.json"
node bench/server.js open "$DATA/case.json" "$DATA/open.json" "$DATA/corpus.sqlite"
```

Compare verdict accuracy on matched cases – only open book has evidence scores. Check where search corrected a wrong answer and where it led the investigator away from a correct one. Keep the answer key with the grader until both runs finish.

```sh
node bench/grade.js fever "$DATA/fever.jsonl" "$DATA/fever-predictions.json"
```

FEVER predictions are a JSON array with id (`fever-` followed by the dataset ID), label and evidence pairs of page name and sentence number. A complete match covers an entire alternative group. For AVeriTeC, each reference question is flagged for matching wording, source URL, answer at that URL and all three together. These diagnostics can miss equivalent wording and alternative sources, and do not reproduce the official leaderboard metric.

The ordinary investigator can load the [four Veritrace examples](https://github.com/noah-art3mis/veritrace/blob/6e139c4/components/workbench.tsx) with `list_examples` – these are unverified inputs with no benchmark labels.
