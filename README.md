# Armillary

Follow a rumour back through the articles and messages that repeated it. Inspect the evidence for the claim itself. The two trails can end in different places.

## Try the prototype

Requires Node.js 24. Run `npm ci` and `npm run dev`, then open the local address printed in the terminal. Run `npm test` for checks and `npm run build` to produce a standalone page in `dist/index.html`.

The airport case is fictional, using sample data with no live searches or model calls. Select Replay to watch the graph grow, or Trace rumour to jump to the closing sequence. Select a chip in the report to inspect the passage or lookup behind it, or a node to leave an instruction saved locally in your browser.

## The investigation we want to support

One investigator can pursue several claims, follow a lead across threads and stop when further work is unlikely to help. The fact-checker can redirect it from any node and has the final say. Tool results update the graph and margin notes together, and leaving pauses work until you choose to resume.

## Documentation

Read the [glossary](GLOSSARY.md), [design guide](DESIGN.md), [session specification](docs/session.md), [methodology](docs/methodology.md), [research notes](docs/research.md) and [architecture](docs/architecture.md). Contributors should also read [AGENTS.md](AGENTS.md) and [REVIEW.md](REVIEW.md).

## License

[MIT](LICENSE). The prototype uses D3 Force, Fraunces, IBM Plex Sans and IBM Plex Mono, each under its own license.
