# Architecture

## Browser builds

The live app, Springfield example and offline replay viewer share the graph workspace in `ui/`. Vite builds each as a separate entry point. Both the local and hosted Node servers serve the live build and handle event streams. The example and replay viewer embed their scripts, styles and fonts so they work offline.

## Prototype

The browser renders a fictional investigation where the graph, margin and report share node identities. Local instructions are kept in browser storage, and the build bundles the interface and fonts into a standalone page.

The standalone viewer in `replay/` reads saved investigations and shares graph rendering with the prototype. Only the benchmark harness uses MCP.

## Autonomous investigations

The local and hosted apps share one case lifecycle, while each entry point supplies its own credentials and access policies. `adapters/workspace.ts` connects `application/cases.ts` to SQLite, file storage, research services and the Pi Durable investigator.

- `domain/` holds evidence, correction and spending rules.
- `application/` coordinates intake, pause, resume and research actions.
- `projections/` builds snapshots, graphs and archives.
- `adapters/` handles provider responses, HTTP status codes and SDK calls.

Run `npx vitest run checks/architecture.test.js application/cases.test.js` to check import direction and test the case lifecycle in memory.

## Investigator

The model chooses actions through named tools, and the host records inputs, outputs, failures, the responsible actor, timestamps and stable identifiers. A tool result updates the graph and conversation together, and replaying saved records must reconstruct both without another search or model call. The model can supply an action’s purpose as part of the call, avoiding a separate narration pass that would add cost and risk diverging from what happened.

Keep discovery, attribution and inference distinct. A search finds a document, a document quotes a passage, and a passage may support, contradict or contextualize a claim. A claim can require several premises together, so preserve missing premises and later corrections, and do not infer a quotation from chronology alone.

A stop instruction targets its thread, and a late result can be recorded without reopening that thread or authorizing new work. Leaving pauses the whole investigation, and resuming must not duplicate completed actions.

## Local investigator

Build for fact-checking first. Keep storage and model access independent where they already serve distinct purposes. Armillary owns the meaning of claims, assessments, corrections and the public investigation log. The [local investigator brief](local-investigator.md) uses Pi Durable as the single runtime and describes the recovery checks.

The [storage decision](adr/0003-investigation-and-media-storage.md) separates the history of a case from the bytes of submitted and retrieved material.

### Recording evidence

A question can express the claim under review in one or more semantic frames via `scopes`, helping the investigator plan what to check. From the sources it actually reads, the investigator builds the [evidence chain](research.md#from-observations-to-a-verdict) from source through observation, assertion and finding to verdict.

- **Source and observation.** `quote` verifies exact text against a saved document, including text extracted from a PDF. For an image, it uses a zero-based region index to select a saved area, checks an excerpt of that region's transcription or description and preserves the reader's uncertainty. Each observation gets a stable ID anchored to its saved source, with a typed selector storing the exact quotation or saved region location. Audio and video intake are outside this workflow.
- **Assertion.** Assertions can be created alongside the observation in `quote`, or linked later with `describe` to connect one or more saved observations to one or more assertions. Each assertion records a statement, a semantic frame and the role values given by the source, preserving attribution, modality and polarity. The harness lists omitted roles, rejects unknown role names and checks that numeric strings appear in the linked observations. The investigator checks semantic entailment – verifying meaning, qualifications and that any number is attributed to the right person, quantity, unit or period.
- **Finding and verdict.** A finding cites assertions or earlier findings, explains how they support, contradict or contextualise the claim or why they are insufficient, and holds any calculations or interpretations. The report cites findings and open gaps and records the advisory verdict.

### What happens when information is missing?

The harness lists omitted frame roles for review without automatically turning them into evidence gaps. Each entry in a finding's `checks` records the current assertion or scoped question ID, the omitted role, a status (`contextualized`, `immaterial`, `inapplicable`, `ambiguous`, `disputed` or `unspecified`) and a reason. A `contextualized` check also requires a value.

For an active `comparison` entry in a question's `scopes`, any verdict other than **Not Enough Evidence** requires a check for every missing role. Each check must target that question, appear on a finding in the report's premise chain and mark the role `contextualized`, `immaterial` or `inapplicable`.

When a question has multiple scopes, a check must include the zero-based `scope` index. Each comparison needs its own checks, even when two comparisons omit the same role. A saved check that cannot be assigned to a scope leaves its finding and dependent verdict outdated. Adding a comparison with missing roles makes an earlier definitive verdict outdated. These rules apply both during an investigation and when reopening it.

A gap can describe a failed image reading or arise in response to a report. Neither the failure nor replacing the report closes that gap.

An evidence gap records a missing premise and flags whether the omission is material – whether it could change the verdict. A role-specific gap also links to the scoped question or assertion missing that role. A finding resolves a gap by naming it in `resolves`, matching the role when specified and citing premises that reach at least one observation absent from those linked to the gap. While any material gap remains open, the report must link each one and use **Not Enough Evidence**.

Recording a material gap or resolving a gap marks an active report outdated. A correction preserves prior history and marks dependent entries outdated, including checks targeting the changed evidence. If that invalidates the only finding resolving a still-current gap, the gap reopens.

### Views over the same evidence

The stored records feed three single-case views.

- **Investigation graph.** Follows the actions taken during the check.
- **Evidence graph.** Follows the premises and gaps behind the verdict.
- **Knowledge graph.** Projects mentions from active assertions on demand, grouped by role and spelling. Potential matches and conflicts prompt review, leaving entity identity and factual verification to the investigator.

The `prior` tool searches the owner's saved investigations and an optional cross-account index of public claims. It can copy a previous source for fresh quotation, but past verdicts carry no authority in the current case. Benchmark samples skip both collections, and cases with a publication cutoff skip the public index.

## Reading images and documents

At intake, a dedicated visual interpreter uses a multimodal model to transcribe visible text, describe visual details and record their locations and any uncertainty. The investigator receives these structured observations and identifies the claims to check. It can run on a text-only model. The investigator has no direct image input or tool for requesting another visual inspection. The fact-checker can open the saved original to review and correct the interpretation.

Keep the original alongside each interpretation. For a screenshot, distinguish text read from the image, visual observations and the investigator’s interpretation of the claim. Record which reader produced each observation and where to look in the original, such as a PDF page or a region of a screenshot. Identify uncertain readings explicitly. A correction to a date should flag the findings that depend on it while preserving the original and the previous reading.

For example, a post says an airport closed overnight. Its photograph shows an empty terminal and its caption names an airport. The photograph alone establishes neither the location nor a closure. A reader should be able to select the proposed claim and see which details come from the caption, the image and the investigator.

## Evidence and saved cases

Corrections follow citations, role checks and gap resolutions. A follow-up can start from a superseded report without depending on its verdict, though stopping a thread still stops all its branches. Reports and benchmark scores trace findings through assertions to the original observations.

Bump `projectionVersion` in `adapters/sqlite/investigations.ts` whenever you change how a case is restored or how its summary, thumbnail or searchable evidence is projected. On first open after an upgrade, Armillary rebuilds stale index entries in a transaction and leaves the original investigations intact.
