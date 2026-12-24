# Investigate in a local browser

Use Node.js 24. Run `npm ci` and `npm start`, then open the printed address.

## Check a real claim

Open Settings to add, replace or remove your keys. Live investigations require OpenRouter for the AI model and Exa for web search. Testing an Exa key runs a search for “armillary sphere” and may incur a charge. Armillary stores keys unencrypted under `~/.armillary/local/keys` or in the Docker library volume. Anyone with access to those files can read them. Removing a key in Settings does not revoke it with the provider. Changes in Settings do not require a restart.

Dedicated keys supplied by the server take precedence for each provider and appear as read-only in Settings. Restart after changing server credentials.

Use dedicated keys in your shell or a private `.env` file in this checkout. Armillary ignores the generic `OPENROUTER_API_KEY` and `EXA_API_KEY` variables. If either `~/.config/armillary/openrouter-key` or `~/.config/armillary/exa-key` exists, the local server uses only those files for provider credentials. Keep each file private and put one key in each.

| Setting                        | Purpose                                                                 |
| ------------------------------ | ----------------------------------------------------------------------- |
| `ARMILLARY_OPENROUTER_API_KEY` | Choose a model through OpenRouter.                                      |
| `ARMILLARY_EXA_API_KEY`        | Search the web and request fallback copies when direct retrieval fails. |

Open the model picker to compare input, output and cached input prices. The star marks the default for new investigations, DeepSeek V4.1 Flash 1214. The example estimates model costs for 100,000 uncached input tokens and 10,000 output tokens. Provider rates can change. Exa charges separately for search and fallback retrieval. Reopening an investigation keeps its original model.

Choose **Advanced → Benchmark cases → AVeriTeC** to search `~/.armillary/averitec-dev.json` by claim or ID. The table shows the speaker, reporting source, location, claim type, checking strategy and whether the case required reannotation. Answer types and source formats summarize all answers for each claim. Clear **Show benchmark details** to see just the claims and dates. **Use as example** loads a claim without submitting it. **Shuffle** reorders the matching cases without opening one or changing your search. Open **Full reference** to see the original verdict, justification, questions and sources. If your file contains only claims and dates, save the [full development set](https://huggingface.co/chenxwh/AVeriTeC/resolve/main/data/dev.json) as `~/.armillary/averitec-reference.json`. The claim, date and position must match.

For dated samples, Exa includes publications through the claim date (UTC). Editing the claim clears this cutoff. For regular checks, the cutoff excludes anything at or after the local time you enter. Armillary excludes search results and opened pages dated at or after the cutoff. Undated material stays available with a warning. Later edits can still appear. The web cutoff does not apply to uploads or material from earlier investigations. Choose **Submit** to start the investigation. See [benchmarks](benchmarks.md) for the development set and licence.

Armillary uses Exa for discovery. Install `pdftotext` for PDFs with embedded text. For a scan, attach the relevant page as an image.

Submit a claim, public link or files together. The selected provider receives the submission and the material the investigator inspects, including relevant earlier evidence it chooses to consult. A separate call reads each submitted image. Exa receives queries and any URLs requested for fallback copies. Avoid sensitive material. The browser connects to a loopback server for a single trusted local user. Run one server per library and keep it private.

## Match published claims

Only import material you have permission to store and share with all users – public access alone does not let you build a permanent database. Check [Google's API terms](https://developers.google.com/terms#e_prohibitions_on_content) before saving search results.

From the repository root, import a ClaimReview JSON file or run a public Google Fact Check search. Google searches require `GOOGLE_FACT_CHECK_API_KEY` in the shell environment. Only the import command queries Google.

```sh
mkdir -p "$HOME/.armillary"
export ARMILLARY_CLAIM_INDEX="$HOME/.armillary/checks.sqlite"
node local/import-checks.ts "$ARMILLARY_CLAIM_INDEX" --file feed.json
node local/import-checks.ts "$ARMILLARY_CLAIM_INDEX" --google "North Bay airport"
```

Set `ARMILLARY_CLAIM_INDEX` to the SQLite file before starting the local or hosted server. In hosted mode, every account can search this file, so import only public material. Private investigations stay in each owner's library.

The investigator can use `prior` to find published claims containing all query terms, ranked by SQLite FTS5. Results include links without ratings, as leads to investigate. Historical searches and benchmark samples skip this index.

## Follow the evidence

Open a question to see its sources and the work under way. Choose a passage to compare the saved words with the publisher's page. A text highlight can fail if a publisher edits the page. Corrections preserve earlier judgements and mark affected findings for review. Stop a thread to leave the other questions running. A report is a recommendation. You decide whether to accept it or pursue another lead.

Questions about a finished check are answered in the log. To reopen the investigation, ask the investigator to check a new source or correct a premise.

A rejected action leaves the evidence unchanged. Select **View errors** in the log to see each rejected action. The investigator receives the invalid reference, its type and the action needed to fix it. An open question records something still unknown about the claim.

The investigator can finish only with a current report linked to findings or evidence gaps. If it stops without one, the case shows **Incomplete investigation**. Open the provisional report to see what was established or choose **Resume** to continue from the saved evidence.

The dollar budget is a threshold. A request already in flight can take the total past it. The display combines reported or estimated model and research costs. If a charge is unconfirmed, check the provider before resuming. Leaving the last connected view pauses work. Reopening a paused case starts no calls.

Armillary keeps local cases, credentials and originals under `~/.armillary/local`. Local storage is unencrypted. Deleting a case removes its records and files from the app. A copy already consulted in another case stays with that case. Deletion cannot recall material already sent to a provider.

## Implementation and checks

[The epic](https://github.com/noah-art3mis/armillary/issues/27) connects the following work.

- [Runtime check](https://github.com/noah-art3mis/armillary/pull/26), storage (#2), record (#3) and investigator (#4) – Pi Durable schedules one investigator. Armillary saves the [investigation history](adr/0002-investigation-memory.md) separately from execution checkpoints. Only explicit submissions and resumes receive a start ticket. Reading a snapshot never opens the scheduler.
- [Browser](https://github.com/noah-art3mis/armillary/pull/34) (#28) – the graph, log and inspector read the same events. [Session scenarios](session.md) describe the intended experience.
- [Research](https://github.com/noah-art3mis/armillary/pull/32) (#29) – [discovery and quotation checks](adr/0001-research-tools.md) use [archived originals](adr/0003-investigation-and-media-storage.md).
- [Providers](https://github.com/noah-art3mis/armillary/pull/33) (#30) – Pi AI handles model access. The investigator only sees a reading of each submitted image.
- Integration (#31) – run `npm test` and `npm run build:local`. The tests use fictional data and recorded model output. They check the tool contracts and recovery, not the accuracy of a live model. Live billing and research need separate verification.

## Independent review

Start the local app with `ARMILLARY_REVIEW=1 npm start` to enable independent review. The reviewer uses your selected OpenRouter model and the case budget, and review calls can incur extra charges. Hosted cases do not run this review.

It makes independent calls to the selected OpenRouter model with the draft and evidence – including saved source text and image readings – to check findings against their sources, challenge the verdict and verify objections. Confirmed objections send the report back for revision. Outcomes appear in the log.
