# Set up Armillary in your terminal

Install Node.js 24 with npm and sign in to Codex or Claude Code. From the root of your Armillary checkout, run the command for your client.

```sh
# Codex
node setup.js codex

# Claude Code
node setup.js claude
```

The script runs `npm ci` and `npm run build`, registers the local MCP server for your user account, and links the skill at `~/.codex/skills/armillary` or `~/.claude/skills/armillary`. It respects `CODEX_HOME` and `CLAUDE_CONFIG_DIR`. Keep the checkout in place because both the server and skill use files inside it.

Start a new chat in any directory and run `$armillary` in Codex or `/armillary` in Claude Code, followed by a claim or public URL. Your agent uses its own search and reading tools, so its usual limits and charges apply.

Run the script again after updating the checkout or fixing a failed install. It stops if a different or disabled `armillary` MCP server is already registered, or if another skill already exists at that path. Check the existing registration with `codex mcp get armillary` or `claude mcp get armillary` and inspect the existing skill before deciding which installation to keep.
