# Armillary

Follow a rumour back through the articles and messages that repeated it. Inspect the evidence for the claim itself. The two trails can end in different places.

## How to use Armillary

[Install Armillary with Docker](INSTALL.md). Ask your agent to follow the guide and open Armillary. Enter your keys in Settings yourself.

Both the local and hosted apps run investigations with Pi Durable. See [local setup](docs/local-investigator.md) and [hosting](docs/hosting.md).

Armillary uses Svelte 5, TypeScript, Tailwind CSS 4 and Vite. Run `npm run check` to type-check and `npm test` to run Vitest.

Run `npm ci` and `npm start` with Node.js 24, then open the printed address.

## Try the prototype

Requires Node.js 24. Run `npm ci` and `npm run dev`, then open the local address printed in the terminal. Run `npm test` for checks and `npm run build` to produce a standalone page in `dist/index.html`.

Run `npm run dev:replay` for the offline viewer or `npm run dev:live` for the investigator. All three development servers support Vite hot updates. The live server starts in a temporary workspace with no provider keys and removes that workspace on a normal shutdown. Try it with the fictional North Bay Airport example. Run `npm start` to work with your saved investigations.

The prototype makes no live searches or model calls. Select **Trace evidence** to follow published checks of the Springfield rumour back to the main claim, and open any card to inspect its connections. Select **Open report** below the graph controls to read the findings. In the menu, **Download graph** exports a [JSON-LD file](docs/ontology.md) and **Submit source** lets you add text, links or images in the current tab.

## Offline replay

Run `npm run build`, then open an `investigation.json` file in `dist/replay.html`. The viewer reads saved events without connecting to an investigator, and the browser prototype can open these files too. Replays may contain private claims, searches, quotations and source links, so review them before sharing.

**Share** embeds the investigation in the link itself. Anyone with the link can read the report and the investigation log. In **Share**, choose **Copy code** and paste it into another Armillary instance. You can also paste a replay link. Neither runs a new investigation.

Choose **Save JSON** from the menu to export a finished investigation. Review the claim, search queries, quotations and URLs before sharing. The file stores source excerpts, and the original pages can change or disappear after the run.

## The investigation we want to support

One investigator can pursue several claims, follow a lead across threads and stop when further work is unlikely to help. The fact-checker can redirect it from any node and has the final say. Tool results update the graph and investigation log together, and leaving pauses work until you choose to resume.

## Documentation

Read the [glossary](GLOSSARY.md), [design guide](DESIGN.md), [session specification](docs/session.md), [methodology](docs/methodology.md), [research notes](docs/research.md), [research tasks for automated fact-checking](docs/fact-checking-tasks.md), [benchmarks](docs/benchmarks.md) and [architecture](docs/architecture.md). Contributors should also read [AGENTS.md](AGENTS.md) and [REVIEW.md](REVIEW.md).

## License

[MIT](LICENSE). The prototype uses D3 Force, Fraunces, IBM Plex Sans and IBM Plex Mono, each under its own license.
