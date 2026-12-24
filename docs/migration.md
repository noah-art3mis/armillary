# Completing the Armillary migration

This plan covers implementation and acceptance for PR #98, starting from revision `7e74d49`. The baseline inventory below reflects that commit, and the verification checks at the end apply to any later revision.

## What the first pass left behind

Although production browser modules moved to TypeScript, `7e74d49` still held 115 JavaScript files (66 Vitest files, 30 browser scenarios and check helpers, 17 benchmark modules, the test fixture and the build script). The server accepted JavaScript without type-checking, exposing product code to unchecked values where the local app imported benchmark collections and AVeriTeC readers, the hosted app used the blind AVeriTeC picker and the workspace loaded the test fixture at runtime.

The clients used 43 Svelte components, yet several controllers still built HTML directly, wrote to hidden fields and attached listeners to elements owned by those components. The live journal mounted a fresh component on every update and read the previous DOM to restore disclosure state. Replay split ownership too, rendering the report and log in Svelte while updating the inspector and playback controls directly in the DOM.

Styling spanned 35 stylesheets totaling 4,416 lines and 931 rules. Of those rules, 270 only applied Tailwind utilities, while the rest mixed theme variables, graph mechanics, typography, layout and control styling.

The build already used Vite plugins, but development served a frozen build from a separate HTTP server.

## Work and acceptance criteria

### 1. Type the runtime, benchmarks and fixtures

Convert all benchmark readers, CLI entry points and modules for grading, scheduling, caching and research to TypeScript. Type external data at the application boundary and distinguish missing data from empty collections, while preserving the blind benchmark path, sample dates, provider choices and scoring. Convert the recorded test model and research adapter, including recorded tool turns, without altering raw SQL, bindings or database formats. Update imports, scripts, container copies and command examples together, and confirm that the benchmark and investigator checks pass without external credentials.

### 2. Type every test and check

Convert the Vitest suites alongside their fixtures using test context types, typed mocks, explicit fixture builders and narrowing assertions, while keeping intentionally malformed inputs at the validation boundary. Convert the browser scenarios and shared fixtures, including simulated streams and requests, and compile them for the Playwright CLI before running them. Keep browser-only callbacks in the browser and Node helpers in the runner. Preserve every existing assertion and verify that Vitest still discovers the complete suite.

Enforce strict type-checking across application code, build scripts, benchmark tools, tests and browser checks, and remove JavaScript allowances. Do not suppress diagnostics, introduce blanket casts or exclude difficult files. Keep generated bundles and dependencies outside the tracked source tree, and audit all references to retired filenames across documentation, workflow commands and Docker inputs.

### 3. Use Vite for development and distribution

Move to a typed Vite configuration with the Svelte and Tailwind plugins. Serve editable source modules during development and verify that editing a component updates an open browser without losing state. Keep the offline prototype and replay builds as self-contained HTML with their fonts, artwork, methodology content and license notices intact, and preserve the live distribution paths consumed by the hosted and local servers. Verify an offline launch with no network dependencies, a live build, both Docker images and the standalone browser scenario.

### 4. Give Svelte ownership of the interface

Move replay routing and playback state into a reactive model that drives the replay inspector, metadata, timeline, menus and sharing controls. Preserve archive import, keyboard actions, focus return and copied links, and keep graph rendering and animation clocks separate from markup.

Use one reactive source for hosted account state, credential status, funding, provider choices and availability, and render it from the settings and home components. Capture the submitted claim, context, sample and files before any asynchronous work so unsent edits remain intact. Render attachments, connection status, spending details, star information, transfer actions and language changes in Svelte, and release object URLs and listeners when their owner is destroyed.

Keep the journal and report mounted across updates so scroll position, open errors, expanded source links, coverage, costs and history survive within the same investigation, and clear case-specific state on navigation. Keep selection, replay position, budget and the active assessment in the workspace, and wire actions through explicit component callbacks. Continue using browser APIs where needed for focus, native dialogs, clipboard, downloads, geometry, pointer capture and scrolling, and keep the safe Markdown renderer alongside the custom graph, canvas and WebGL code.

### 5. Move ordinary styling to Tailwind

Move layout, spacing, sizing, typography, borders, colors and interaction variants onto the owning elements or shared components. Work through controls first, then the journal and panels, replay, the standalone workbench and methodology, removing unused selectors as ownership moves. Keep shared tokens, font definitions, native browser quirks, geometry, complex motion and reduced-motion rules in CSS where that is clearer, and preserve the hand-drawn SVG paths. Test both themes, keyboard focus, narrow views, forced colors, text wrapping and motion preferences.

## Verification and delivery

Capture the same local read-only investigation after reload at 1440 × 900 and 390 × 844, comparing the graph, log, source links, report, settings and replay, and use Springfield for the standalone prototype. Exercise a live stream while reading earlier entries, then switch cases and confirm that no state carries over. Verify delayed configuration and uploads, credential cancellation, stale responses and benchmark isolation.

Audit tracked source extensions, the files covered by the TypeScript projects, stale imports and any remaining direct DOM rendering or custom CSS. Run `npm ci` on Node 24, `npm run check`, `npm test`, `npm run build`, `npm run build:local`, distribution checks, hosted and local browser checks and `git diff --check`. Run the container smoke tests in CI, and record any failures and resolutions in the PR. Reconcile concurrent changes, get an independent review and leave the combined PR open for the owner, since deployment requires separate authorization.

## Implementation and regression checks

### Source inventory

The file map records the files at migration time. Run `git ls-files '*.ts' '*.svelte'` for the current inventory. No JavaScript files are tracked. PR #101 extended eight JavaScript files on the base branch. Its FACTCK.BR reader, HTTP checks, picker and comparison now use the shared TypeScript collection registry and Svelte controls. PR #99 retired `hosted/reference.test.js` when introducing the shared benchmark picker, and the same migration covers its sample code and tests. PR #100 added the public claim index importer and extended the matching and hosted health tests in their TypeScript suites. The file map below records every original path.

The server project uses `NodeNext` module resolution and the browser project uses Vite resolution, both with strict mode enabled. `checks/typescript.test.ts` compares their combined file lists against Git, so adding JavaScript, dropping strict mode or leaving a tracked module outside both projects fails CI. Handwritten SVG paths stay in the components and `web/icons.ts`, and database code continues to use parameterized SQL.

### State and rendering

- `web/home-state.svelte.ts` coordinates account and provider state, which Home, Settings and Library read directly. A configuration response arriving after navigation cannot overwrite a newer result, even on failure. Intake captures the submitted text, attachments and benchmark choice before awaiting credentials.
- `web/workspace.svelte.ts` owns the active view, budget, assessment, selection, draft and playback. `MessageComposer` handles input and keyboard events, while `InvestigationSheet` and `LiveReport` stay mounted across updates. `web/journal-view.ts` follows new entries only while the reader is at the end, and changing cases resets disclosures.
- `ui/Header.svelte` owns theme and logo selection, and `ui/Report.svelte` owns report buttons and clipboard feedback. `Replay.svelte` supplies the offline report and controls playback, while `ReplayImport.svelte` handles both entry points. `SourceEditor.svelte` owns source files and previews. Language changes update through reactive labels.
- `ui/GraphCard.svelte` renders the cards, and `ui/GraphWorkspace.svelte` and `ui/Methodology.svelte` share layout and camera controls. The methodology page has its own inspector, so switching pages keeps controls inside each page's DOM tree. `prototype/Journal.svelte` renders the log and node index for Springfield and offline replay, with tab state driving keyboard navigation, selection and panel visibility.
- The live workspace owns the route, open inspector, journal and connection actions. `web/Excerpt.svelte` measures overflow and reserves space for the expansion button, and `web/BenchmarkPicker.svelte` receives the action to open a sample. Graph positioning, drag gestures, scrolling and focus still use browser APIs. Component Tailwind classes style the report, sharing, journal tabs, graph controls and live forms. Shared rules still cover generated markup, typography, graph states, geometry, motion and theme variables.
- The graph still measures nodes, handles pointer gestures and draws connections. During a running investigation, the camera follows the newest card on a single branch until the reader takes control, while completed cases and multiple branches keep the overview. Browser APIs still handle focus, native dialogs, scrolling, WebGL, clipboard access and object URLs, and the Markdown renderer keeps its restricted element set.

### Styling and delivery

Tailwind utilities live on components and in shared rules using `@apply`. The remaining stylesheets cover theme variables, fonts, shared controls, selectors for generated content, graph layout, animation, responsive states and browser-specific rules.

For a manual visual check, reload a real case from the local fixtures at 1440 × 900 and 390 × 844, inspect the graph and log, then open the report and a source. Switch themes, enable reduced motion and confirm that a selected node stays readable.

Run `npm ci` on Node 24, then start the prototype with `npm run dev`, the viewer with `npm run dev:replay` or the investigator with `npm run dev:live`. Each command serves its own entry at the printed URL. Live development uses the local API with an empty environment and a temporary directory, accepts same-origin requests and removes that directory on a normal shutdown. Run `node checks/development.ts` to verify all three entries, origin checks and the fictional airport stream. To check hot updates, open a populated route, edit a visible component and confirm the change appears without a page reload. Build the portable pages with `npm run build` and the investigator with `npm run build:local` before checking the distributions.

1. Run `npm run check`, `npm test` and `git diff --check`. The test suite covers the source inventory, imports, persistence, test fixtures and benchmark readers.
2. After both builds, run `node checks/distribution.ts`. Install the Playwright CLI version pinned in the workflow, then run `node checks/standalone-smoke.ts` to verify Springfield, offline replay, navigation and graph dragging. The runner stages the fictional archive in a disposable directory.
3. Run `node checks/hosted-smoke.ts` and `node checks/local-smoke.ts` for the hosted and local workflows, covering credential cancellation, stale requests, benchmark selection, the camera and stream updates. The browser checks use fixtures and simulated providers, and CI also boots both containers.

### How to audit a change

An earlier check edited a graph card without touching the Methodology page that mounted it. Editing that page dropped every card and the outline while the rest of the app kept running, a failure that a passing build and file counts alone missed. Exercise both the component that owns the state and the child that renders it.

| What to exercise                                           | Owner                                                                                                   | What to verify                                                                                                                                                                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Edit Methodology, then its outline, in all three Vite apps | `ui/Methodology.svelte` and `prototype/MethodOutline.svelte`                                            | `checks/development.ts` keeps the graph, selected topic and inspector, switches back to all topics and returns to the case without reloading.                                                                         |
| Edit the graph, workspace and report with a case open      | `ui/GraphWorkspace.svelte`, `prototype/Standalone.svelte`, `web/Live.svelte` and `replay/Replay.svelte` | `checks/development.ts` selects a card and changes layout after replacement. In live and replay, inspect a citation, replace the report and reopen it.                                                                |
| Open and dismiss citations, pin evidence and change cases  | `web/Prose.svelte`, `web/panels.svelte.ts`, `ui/Report.svelte` and `replay/ReplayDialog.svelte`         | Run the controls, workbench and standalone browser checks. Focus returns to the trigger, pins stay in their case and the dialog renders its own inspector through a snippet.                                          |
| Change credentials, provider choices and account settings  | `web/Settings.svelte` and the forms it renders                                                          | Run the provider settings scenario. A cancelled or failed key check leaves the previous key intact.                                                                                                                   |
| Inspect shared controls and focus styles                   | `ui/Actions.svelte` and the components using it                                                         | Run the controls scenario on the design examples and the forced colors scenario on the claim field, composer and keyboard focus after dismissal. Compare populated desktop and mobile screenshots for visual changes. |

The live development check also replaces `Header.svelte` and `CaseStatus.svelte`. After each edit, focus the spending button and confirm that the breakdown opens and the case has exactly one status. Check that the branch toggle updates both its visible text and accessible label. The evidence inspector scenario covers expansion and collapse.

On Home, type a claim and attach a sample text file. Edit `Home.svelte`, `StarTargets.svelte` and `Live.svelte` in turn. The claim and attachment must survive each edit. Remove the file to confirm the control still works. The canvas must match its display size and the star buttons must remain positioned. `StarTargets.svelte` releases observers, event handlers and shader resources on unmount.

After replacing `Live.svelte`, open Saved investigations and wait for the saved case to appear. Close it, open Settings and test Privacy and the model picker. Repeat these checks after replacing `Settings.svelte` and `Library.svelte`.

Because Home actions outlive these components, resolve each dialog when you open it and ignore late responses after it closes or unmounts.

Open Browse, filter the results and edit `Knowledge.svelte`. The dialog must stay open with the same query and matching results. Close the dialog and hover over a graph card. Its preview must appear in the workbench. The workspace owns the Browse state so a remounted dialog can reopen without trapping later previews.

For each new screen, locate its markup, driving state and cleanup for listeners, timers and object URLs. Keep ordinary content, controls and layout in Svelte and Tailwind, and trace each DOM write to its purpose. Check generated Markdown, SVG geometry, shared styles and browser interactions separately. If a screen needs a new exception, document its purpose and how to exercise it here.

## File map

| Starting path                                | Integrated path                              |
| -------------------------------------------- | -------------------------------------------- |
| `adapters/http/stream.test.js`               | `adapters/http/stream.test.ts`               |
| `adapters/openrouter/index.test.js`          | `adapters/openrouter/index.test.ts`          |
| `adapters/openrouter/review.test.js`         | `adapters/openrouter/review.test.ts`         |
| `adapters/research/documents.test.js`        | `adapters/research/documents.test.ts`        |
| `adapters/research/index.test.js`            | `adapters/research/index.test.ts`            |
| `adapters/research/pdf-env.test.js`          | `adapters/research/pdf-env.test.ts`          |
| `adapters/sqlite/investigations.test.js`     | `adapters/sqlite/investigations.test.ts`     |
| `application/actions.test.js`                | `application/actions.test.ts`                |
| `application/cases.test.js`                  | `application/cases.test.ts`                  |
| `application/investigator.test.js`           | `application/investigator.test.ts`           |
| `bench/access.js`                            | `bench/access.ts`                            |
| `bench/averitec.js`                          | `bench/averitec.ts`                          |
| `bench/benchmark.test.js`                    | `bench/benchmark.test.ts`                    |
| `bench/collections.js`                       | `bench/collections.ts`                       |
| `bench/collections.test.js`                  | `bench/collections.test.ts`                  |
| `bench/document-cache.js`                    | `bench/document-cache.ts`                    |
| `bench/document-cache.test.js`               | `bench/document-cache.test.ts`               |
| `bench/document-grade.js`                    | `bench/document-grade.ts`                    |
| `bench/document.js`                          | `bench/document.ts`                          |
| `bench/document.test.js`                     | `bench/document.test.ts`                     |
| `bench/ev2r.js`                              | `bench/ev2r.ts`                              |
| `bench/ev2r.test.js`                         | `bench/ev2r.test.ts`                         |
| `bench/grade.js`                             | `bench/grade.ts`                             |
| `bench/historical.js`                        | `bench/historical.ts`                        |
| `bench/historical.test.js`                   | `bench/historical.test.ts`                   |
| `bench/investigation.js`                     | `bench/investigation.ts`                     |
| `bench/investigation.test.js`                | `bench/investigation.test.ts`                |
| `bench/ollama.js`                            | `bench/ollama.ts`                            |
| `bench/pair.js`                              | `bench/pair.ts`                              |
| `bench/schedule/pages.js`                    | `bench/schedule/pages.ts`                    |
| `bench/score.js`                             | `bench/score.ts`                             |
| `bench/score.test.js`                        | `bench/score.test.ts`                        |
| `bench/search.js`                            | `bench/search.ts`                            |
| `bench/server.js`                            | `bench/server.ts`                            |
| `bench/submission.js`                        | `bench/submission.ts`                        |
| `build.js`                                   | `build.ts`                                   |
| `checks/architecture.test.js`                | `checks/architecture.test.ts`                |
| `checks/browser-session.js`                  | `checks/browser-session.ts`                  |
| `checks/browser.js`                          | `checks/browser.ts`                          |
| `checks/camera.js`                           | `checks/camera.ts`                           |
| `checks/distribution.js`                     | `checks/distribution.ts`                     |
| `checks/durable-airport.js`                  | `checks/durable-airport.ts`                  |
| `checks/durable-airport.test.js`             | `checks/durable-airport.test.ts`             |
| `checks/fixtures/interrupt-airport.js`       | `checks/fixtures/interrupt-airport.ts`       |
| `checks/frames.test.js`                      | `checks/frames.test.ts`                      |
| `checks/graph-drag.js`                       | `checks/graph-drag.ts`                       |
| `checks/hosted-smoke.js`                     | `checks/hosted-smoke.ts`                     |
| `checks/investigator/budget.test.js`         | `checks/investigator/budget.test.ts`         |
| `checks/investigator/evidence.test.js`       | `checks/investigator/evidence.test.ts`       |
| `checks/investigator/fixtures.js`            | `checks/investigator/fixtures.ts`            |
| `checks/investigator/lifecycle.test.js`      | `checks/investigator/lifecycle.test.ts`      |
| `checks/investigator/messages.test.js`       | `checks/investigator/messages.test.ts`       |
| `checks/investigator/research.test.js`       | `checks/investigator/research.test.ts`       |
| `checks/investigator/uploads.test.js`        | `checks/investigator/uploads.test.ts`        |
| `checks/knowledge.test.js`                   | `checks/knowledge.test.ts`                   |
| `checks/local-smoke.js`                      | `checks/local-smoke.ts`                      |
| `checks/matching.test.js`                    | `checks/matching.test.ts`                    |
| `checks/navigation.js`                       | `checks/navigation.ts`                       |
| `checks/replay-browser.js`                   | `checks/replay-browser.ts`                   |
| `checks/report-review.test.js`               | `checks/report-review.test.ts`               |
| `checks/review-runtime.test.js`              | `checks/review-runtime.test.ts`              |
| `domain/history.test.js`                     | `domain/history.test.ts`                     |
| `domain/investigation.test.js`               | `domain/investigation.test.ts`               |
| `fixtures/airport.js`                        | `fixtures/airport.ts`                        |
| `hosted/access.test.js`                      | `hosted/access.test.ts`                      |
| `hosted/allowance.test.js`                   | `hosted/allowance.test.ts`                   |
| `hosted/check.browser.js`                    | `hosted/check.browser.ts`                    |
| `hosted/reference.test.js`                   | Retired in PR #99                            |
| `hosted/server.test.js`                      | `hosted/server.test.ts`                      |
| `local/credentials.test.js`                  | `local/credentials.test.ts`                  |
| `local/http.test.js`                         | `local/http.test.ts`                         |
| `local/keys.test.js`                         | `local/keys.test.ts`                         |
| `prototype/layout.test.js`                   | `prototype/layout.test.ts`                   |
| `prototype/motion.test.js`                   | `prototype/motion.test.ts`                   |
| `prototype/session.test.js`                  | `prototype/session.test.ts`                  |
| `prototype/source.test.js`                   | `prototype/source.test.ts`                   |
| `replay/archive.test.js`                     | `replay/archive.test.ts`                     |
| `replay/share.test.js`                       | `replay/share.test.ts`                       |
| `replay/trail.test.js`                       | `replay/trail.test.ts`                       |
| `semantics.test.js`                          | `semantics.test.ts`                          |
| `web/benchmarks.test.js`                     | `web/benchmarks.test.ts`                     |
| `web/browser/benchmark-picker.scenario.js`   | `web/browser/benchmark-picker.scenario.ts`   |
| `web/browser/completed-report.scenario.js`   | `web/browser/completed-report.scenario.ts`   |
| `web/browser/evidence-inspector.scenario.js` | `web/browser/evidence-inspector.scenario.ts` |
| `web/browser/failed-submission.scenario.js`  | `web/browser/failed-submission.scenario.ts`  |
| `web/browser/fixture.js`                     | `web/browser/fixture.ts`                     |
| `web/browser/fixture.test.js`                | `web/browser/fixture.test.ts`                |
| `web/browser/incomplete-report.scenario.js`  | `web/browser/incomplete-report.scenario.ts`  |
| `web/browser/live-updates.scenario.js`       | `web/browser/live-updates.scenario.ts`       |
| `web/browser/local-keys.scenario.js`         | `web/browser/local-keys.scenario.ts`         |
| `web/browser/provider-settings.scenario.js`  | `web/browser/provider-settings.scenario.ts`  |
| `web/browser/run.js`                         | `web/browser/run.ts`                         |
| `web/browser/saved-library.scenario.js`      | `web/browser/saved-library.scenario.ts`      |
| `web/browser/stale-picker.scenario.js`       | `web/browser/stale-picker.scenario.ts`       |
| `web/build.test.js`                          | `web/build.test.ts`                          |
| `web/context.test.js`                        | `web/context.test.ts`                        |
| `web/controls.browser.js`                    | `web/controls.browser.ts`                    |
| `web/events.test.js`                         | `web/events.test.ts`                         |
| `web/follow.browser.js`                      | `web/follow.browser.ts`                      |
| `web/journal.test.js`                        | `web/journal.test.ts`                        |
| `web/language.test.js`                       | `web/language.test.ts`                       |
| `web/models.test.js`                         | `web/models.test.ts`                         |
| `web/panel-search.test.js`                   | `web/panel-search.test.ts`                   |
| `web/portable.test.js`                       | `web/portable.test.ts`                       |
| `web/projections.browser.js`                 | `web/projections.browser.ts`                 |
| `web/projections.test.js`                    | `web/projections.test.ts`                    |
| `web/pulse.browser.js`                       | `web/pulse.browser.ts`                       |
| `web/pulse.test.js`                          | `web/pulse.test.ts`                          |
| `web/replay.test.js`                         | `web/replay.test.ts`                         |
| `web/sky.test.js`                            | `web/sky.test.ts`                            |
| `web/star-cards.test.js`                     | `web/star-cards.test.ts`                     |
| `web/tokens.test.js`                         | `web/tokens.test.ts`                         |
| `web/transport.test.js`                      | `web/transport.test.ts`                      |
| `web/workbench.browser.js`                   | `web/workbench.browser.ts`                   |
| `web/workspace.test.js`                      | `web/workspace.test.ts`                      |
