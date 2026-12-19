# Armillary

Follow a rumour back through the articles and messages that repeated it. Inspect the evidence for the claim itself. The two trails can end in different places.

## Try the prototype

Requires Node.js 24. Run `npm ci` and `npm run dev`, then open the local address printed in the terminal. Run `npm test` for checks and `npm run build` to produce a standalone page in `dist/index.html`.

Select Trace evidence to follow published checks of the Springfield rumour back to the main claim. Open a card to inspect its connections or copy its ID and context for your agent. The menu contains the report and a [JSON-LD download](docs/ontology.md). You can also add text, links or images as a separate source in this tab. The page makes no live searches or model calls.

## Investigate with your coding agent

Run `npm ci` from the checkout with Node.js 24, then register the server for your client.

```sh
npm ci
# Codex
codex mcp add armillary -- node "$PWD/mcp/server.js"
# Claude Code
claude mcp add --transport stdio armillary -- node "$PWD/mcp/server.js"
```

Open a new session in this checkout and type `$armillary` in Codex or `/armillary` in Claude Code followed by the text you want to check. To return later, follow the same command with `resume` and the investigation ID. Leave the checkout in place because the client saves its path.

Your agent uses its own search and reading tools, so its normal usage limits and charges apply. The local MCP server saves the source, searches, passages, assessments and report as plain text in a SQLite database at `~/.armillary/sessions.sqlite`, and anyone with access to the server through your client can read saved cases by ID. Keep sensitive material out. The Springfield example is separate and cannot display these sessions yet.

## The investigation we want to support

One investigator can pursue several claims, follow a lead across threads and stop when further work is unlikely to help. The fact-checker can redirect it from any node and has the final say. Tool results update the graph and margin notes together, and leaving pauses work until you choose to resume.

## Documentation

Read the [glossary](GLOSSARY.md), [design guide](DESIGN.md), [session specification](docs/session.md), [methodology](docs/methodology.md), [research notes](docs/research.md), [benchmarks](docs/benchmarks.md) and [architecture](docs/architecture.md). Contributors should also read [AGENTS.md](AGENTS.md) and [REVIEW.md](REVIEW.md).

## License

[MIT](LICENSE). The prototype uses D3 Force, Fraunces, IBM Plex Sans and IBM Plex Mono, each under its own license.
