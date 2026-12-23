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

## Trace a course schedule across documents

### Conclusions – 22 December 2026

The fictional case separates finding a schedule from reading all its tabs. A scripted client retrieved and cited all three sections through the HTML views, while the reader missed the link inside the PDF, the embedded frame and the workbook text. Because the script knows the route and expected answers, it checks the tools and grader. No model was tested.

### Run offline

Run the fixture with a fresh output directory. The test deliberately attempts an unauthorized shortcut to verify that the server rejects it, so expect that failure in the trace.

```sh
ARMILLARY_FIXTURE_RUN="$DATA/probe" node --test bench/document.test.js
node bench/document-grade.js "$DATA/probe"
```

For a blind trial, use the isolated driver described above and expose only this MCP server – keep the repository, answer key, output directory and other tools out of reach. The server provides the question, literal search over entry pages, document reading, link following, optional checkpoints and final submission.

```sh
"$DRIVER" node bench/document.js frozen "$DATA/run"
node bench/document-grade.js "$DATA/run"
```

### Run with public documents

```sh
"$DRIVER" node bench/document.js live "$DATA/live-run" "$DATA/case.json"
node bench/document-grade.js "$DATA/live-run" "$DATA/key.json"
```

Use `bench/schedule/case.json` and `bench/schedule/key.json` as templates, and keep real cases and captures outside the repository. Live mode searches a supplied index of starting pages, then fetches public HTTPS documents through the ordinary reader. The exclusive cutoff filters only the index, and pages can change after indexing, so date the key and compare each captured version with it before interpreting a miss.

### Read the results

Each section is identified by track, code and teacher. The grader matches spelling exactly and preserves repeated sections. An exact answer also requires the requested term and status. **Retrieved** counts reference passages in opened pages, while **grounded** counts correct sections with the expected URL, sheet and row plus a matching quotation – so a correct guess can score zero grounded sections.

Inspect `trace.jsonl` for searches, failed calls, repeated reads and the paths to each source. **Recovery** records a grounded section first reached after an unreadable document. **Checkpoints** compare the first tentative schedule with the final answer (without a checkpoint, revision remains unknown). **Link probes** return `null` for any page the investigator never opened.

## Reviewing local reports

Before accepting a report, Armillary asks the selected model to check each finding against the saved text behind its quotations. A fresh reviewer then challenges the draft, a separate call verifies any objections, and confirmed defects go back to the investigator for repairs that the verifier checks. Substantial changes to the verdict, interpretation or decisive evidence trigger another full review. The fictional airport demo uses a recorded script instead.

Open the investigation log to see the reasoning. Check the original source before relying on a finding, because saved extracts can omit context and transcriptions can misread images. The reviewer uses the same model as the investigator and can repeat its mistakes. Review calls also count toward the case budget.

## Comparing saved investigations

Run `node bench/investigation.js case.json dev.json INDEX ratings.json` with a local export and the matching zero-based AVeriTeC index. The scorer compares passages and verdicts before and after follow-ups. Omit `ratings.json` for automatic measurements only – missing judgments stay `null`.

To judge evidence manually, include these fields in `ratings.json`:

- `report`: report ID.
- `scope`: boolean for whether the interpretation preserves the claim.
- `questions`: array of cited passage ID arrays, in gold question order.
- `supported`: booleans keyed by cited finding ID.
- `ignoredGaps`: IDs of overlooked gaps.

### Conclusions from the December 2026 pilot

On four public AVeriTeC development claims, DeepSeek V4.1 Flash 1214 with Exa matched three labels at baseline and two with dates, compact retrieval and one review pass. The candidate fixed an unsupported refutation but missed two labels that matched at baseline. Recorded usage rose from 4,539,882 to 8,679,187 tokens, including 8,206,255 cached input tokens in the candidate. Because the changes ran together and live search varied, this sample cannot isolate individual effects.

A follow-up source audit covered 18 findings across the four saved drafts. The critic and verifier blocked a draft whose headline treated a partly unsupported claim as supported, and a separate replay of a revised verdict raised another objection. Because these checks exercised saved drafts, they do not establish the final workflow's end-to-end accuracy.

Keep relevance scoring experimental. Of 170 hits, 7 were graded irrelevant, 63 context and 100 central, and three context hits supplied quoted passages. Filtering for central hits alone would have hidden evidence, so compare the next revision on held-out claims before choosing a default filter.

## Investigator and media experiments – 23 December 2026

### Investigators

Keep the current default until a larger held-out comparison tests whether these differences persist. Across four AVeriTeC development claims, Muse Ember 1.1 matched the most reference verdicts (3/4), GPT-6 Luna finished all four at the lowest recorded cost, and DeepSeek Flash matched both claims it finished while hitting the budget stop on the other two.

| Investigator   | Finished | Matched | Recorded USD | USD per match |
| -------------- | -------- | ------- | ------------ | ------------- |
| Muse Ember 1.1 | 4        | 3       | 0.443        | 0.148         |
| GPT-6 Luna     | 4        | 2       | 0.177        | 0.089         |
| DeepSeek Flash | 2        | 2       | 0.511        | 0.256         |

At revision `59aabac`, each model investigated claims 233, 258, 360 and 474 once with the original claim date, fresh Exa searches, no publication cutoff and its own provider’s review, without seeing reference labels or earlier drafts. Live search varied between runs. The US$0.16 budget stop halts further calls, so the final call can push spending above it. Recorded costs include searches and stopped attempts, though interrupted calls may be missing from DeepSeek 360, Muse 258 and Luna 474.

All three models matched 233 and 474, while only Muse matched the mixed verdict on 360 by distinguishing trained staff from employers. On 258, neither completed report matched the reference refutation – both questioned whether voting had begun. Check interpretation separately from label agreement in the next comparison.

### Media inputs

All three models read the fictional airport PNG correctly, but none could verify a quotation because the verifier checks document text while the image reading lives in a separate region. DeepSeek filed a report citing only a gap, whereas Muse and Luna left the investigation incomplete. Test verification against the original image region before relying on image citations.

The upload API rejected the fictional WAV with HTTP 400, and the local reader rejected both WAV and MP3 before any model received audio. Transcription and real-world media remain untested.
