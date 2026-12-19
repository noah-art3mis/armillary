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

FEVER supports scoring only. For an AVeriTeC run, save one task line as `case.json`, prepare a frozen corpus and choose a fresh output path, then run the command below as the benchmark host's only MCP server. Use a clean agent session without the ordinary Armillary skill, web access, shell, file tools or access to the answer key. The server cannot disable other host tools or remove prior model knowledge.

```sh
node bench/server.js "$DATA/case.json" "$DATA/corpus.json" "$DATA/prediction.json"
```

The frozen corpus is a JSON array of independently collected snapshots. Each needs a unique string id, original url, country relevant to the evidence, verified published and captured dates in `YYYY-MM-DD` format, and only the text preserved in that capture. Exclude fact-checks and derived answers. The server trusts this metadata. Search matches literal text in the same country and requires publication and capture before the estimated claim day – unknown dates, missing locations and same-day captures cannot establish eligibility, and cases without a country cannot start.

Ask the agent to use `get_case`, `search` and `submit`. The output records queries, returned IDs, quoted passages and answers. Grade predictions separately.

```sh
node bench/grade.js averitec "$DATA/dev.json" "$DATA/prediction.json"
node bench/grade.js fever "$DATA/fever.jsonl" "$DATA/fever-predictions.json"
```

FEVER predictions are a JSON array with id (`fever-` followed by the dataset ID), label and evidence pairs of page name and sentence number. A complete match covers an entire alternative group. For AVeriTeC, each reference question is flagged for matching wording, source URL, answer at that URL and all three together. These diagnostics can miss equivalent wording and alternative sources, and do not reproduce the official leaderboard metric.

The ordinary investigator can load the [four Veritrace examples](https://github.com/noah-art3mis/veritrace/blob/6e139c4/components/workbench.tsx) with `list_examples` – these are unverified inputs with no benchmark labels.
