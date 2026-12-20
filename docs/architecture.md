# Architecture

## Prototype

The browser renders a fictional investigation where the graph, margin and report share node identities. Local instructions are kept in browser storage, and the build bundles the interface and fonts into a standalone page.

## How the viewer connects

The same graph runs inside an MCP Apps host and in a browser. When the agent calls `start_investigation` or `open_graph`, the host loads the bundled viewer, which calls `read_graph` with the session and its position in the event stream. Writes wake waiting readers in the same process, and after 20 seconds of silence the viewer requests updates again until it receives the report. Reopening a case reads the saved events without running another search.

## Investigator

The model chooses actions through named tools, and the host records inputs, outputs, failures, the responsible actor, timestamps and stable identifiers. A tool result updates the graph and conversation together, and replaying saved records must reconstruct both without another search or model call. The model can supply an action’s purpose as part of the call, avoiding a separate narration pass that would add cost and risk diverging from what happened.

Keep discovery, attribution and inference distinct. A search finds a document, a document quotes a passage, and a passage may support, contradict or contextualize a claim. A claim can require several premises together, so preserve missing premises and later corrections, and do not infer a quotation from chronology alone.

A stop instruction targets its thread, and a late result can be recorded without reopening that thread or authorizing new work. Leaving pauses the whole investigation, and resuming must not duplicate completed actions.

Storage location, access control, provider choices and spending limits remain open.
