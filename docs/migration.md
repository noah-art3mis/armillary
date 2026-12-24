# Completing the Armillary migration

This plan covers implementation and acceptance for PR #98, starting from revision `7e74d49`. The baseline inventory below reflects that commit, and the verification checks at the end apply to any later revision.

## What the first pass left behind

Although production browser modules moved to TypeScript, `7e74d49` still held 115 JavaScript files (66 Vitest files, 30 browser scenarios and check helpers, 17 benchmark modules, the airport fixture and the build script). The server accepted JavaScript without type-checking, exposing product code to unchecked values where the local app imported benchmark collections and AVeriTeC readers, the hosted app used the blind AVeriTeC picker and the workspace loaded the airport fixture at runtime.

The clients used 43 Svelte components, yet several controllers still built HTML directly, wrote to hidden fields and attached listeners to elements owned by those components. The live journal mounted a fresh component on every update and read the previous DOM to restore disclosure state. Replay split ownership too, rendering the report and log in Svelte while updating the inspector and playback controls directly in the DOM.

Styling spanned 35 stylesheets totaling 4,416 lines and 931 rules. Of those rules, 270 only applied Tailwind utilities, while the rest mixed theme variables, graph mechanics, typography, layout and control styling.

The build already used Vite plugins, but development served a frozen build from a separate HTTP server.

## Work and acceptance criteria

### 1. Type the runtime, benchmarks and fixtures

Convert all benchmark readers, CLI entry points and modules for grading, scheduling, caching and research to TypeScript. Type external data at the application boundary and distinguish missing data from empty collections, while preserving the blind benchmark path, sample dates, provider choices and scoring. Convert the fictional airport model and research adapter, including recorded tool turns, without altering raw SQL, bindings or database formats. Update imports, scripts, container copies and command examples together, and confirm that the benchmark and airport checks pass without external credentials.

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

Capture the same fictional airport investigation after reload at 1440 × 900 and 390 × 844, comparing the graph, log, source links, report, settings and replay, and use Springfield for the standalone prototype. Exercise a live stream while reading earlier entries, then switch cases and confirm that no state carries over. Verify delayed configuration and uploads, credential cancellation, stale responses and benchmark isolation.

Audit tracked source extensions, the files covered by the TypeScript projects, stale imports and any remaining direct DOM rendering or custom CSS. Run `npm ci` on Node 24, `npm run check`, `npm test`, `npm run build`, `npm run build:local`, distribution checks, hosted and local browser checks and `git diff --check`. Run the container smoke tests in CI, and record any failures and resolutions in the PR. Reconcile concurrent changes, get an independent review and leave the combined PR open for the owner, since deployment requires separate authorization.
