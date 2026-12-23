# Architecture

## Prototype

The browser renders a fictional investigation where the graph, margin and report share node identities. Local instructions are kept in browser storage, and the build bundles the interface and fonts into a standalone page.

## How the viewer connects

The same graph runs inside an MCP Apps host and in a browser. When the agent calls `start_investigation` or `open_graph`, the host loads the bundled viewer, which calls `read_graph` with the session and its position in the event stream. Writes wake waiting readers in the same process, and after 20 seconds of silence the viewer requests updates again until it receives the report. Reopening a case reads the saved events without running another search.

## Autonomous investigations

The local and hosted apps share one case lifecycle, while each entry point supplies its own credentials and access policies. `adapters/workspace.js` connects `application/cases.js` to SQLite, file storage, research services and the Pi Durable investigator. The MCP server keeps a separate, agent-driven workflow.

- `domain/` holds evidence, correction and spending rules.
- `application/` coordinates intake, pause, resume and research actions.
- `projections/` builds snapshots, graphs and archives.
- `adapters/` handles provider responses, HTTP status codes and SDK calls.

Run `node --test checks/architecture.test.js application/cases.test.js` to verify import direction and exercise the case lifecycle in memory.

## Investigator

The model chooses actions through named tools, and the host records inputs, outputs, failures, the responsible actor, timestamps and stable identifiers. A tool result updates the graph and conversation together, and replaying saved records must reconstruct both without another search or model call. The model can supply an action’s purpose as part of the call, avoiding a separate narration pass that would add cost and risk diverging from what happened.

Keep discovery, attribution and inference distinct. A search finds a document, a document quotes a passage, and a passage may support, contradict or contextualize a claim. A claim can require several premises together, so preserve missing premises and later corrections, and do not infer a quotation from chronology alone.

A stop instruction targets its thread, and a late result can be recorded without reopening that thread or authorizing new work. Leaving pauses the whole investigation, and resuming must not duplicate completed actions.

## Local investigator

Build for fact-checking first. Keep storage and model access independent where they already serve distinct purposes. Armillary owns the meaning of claims, assessments, corrections and the public investigation log. The [local investigator brief](local-investigator.md) uses Pi Durable as the single runtime and describes the recovery checks.

The [storage decision](adr/0003-investigation-and-media-storage.md) separates the history of a case from the bytes of submitted and retrieved material. The existing MCP server and live document reader still use SQLite and local files directly.

## Reading images and documents

At intake, a dedicated visual interpreter uses a multimodal model to transcribe visible text, describe visual details and record their locations and any uncertainty. The investigator receives these structured observations and identifies the claims to check. It can run on a text-only model. The investigator has no direct image input or tool for requesting another visual inspection. The fact-checker can open the saved original to review and correct the interpretation.

Keep the original alongside each interpretation. For a screenshot, distinguish text read from the image, visual observations and the investigator’s interpretation of the claim. Record which reader produced each observation and where to look in the original, such as a PDF page or a region of a screenshot. Identify uncertain readings explicitly. A correction to a date should flag the findings that depend on it while preserving the original and the previous reading.

For example, a post says an airport closed overnight. Its photograph shows an empty terminal and its caption names an airport. The photograph alone establishes neither the location nor a closure. A reader should be able to select the proposed claim and see which details come from the caption, the image and the investigator.
