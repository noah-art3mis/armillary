# Armillary

Start with README.md for the prototype boundary. Read GLOSSARY.md for domain changes, DESIGN.md for visuals and motion, docs/session.md for interactions, and docs/architecture.md for session and investigator changes. Consult docs/methodology.md and docs/research.md when changing how evidence is assessed.

## Workflow

Fetch origin and create a task worktree on a branch from origin/main. Verify the remote is https://github.com/noah-art3mis/armillary.git before pushing. Use feature branches and pull requests. Do not push directly to main. The owner decides merges involving code. Documentation-only pull requests may be merged by an authorized agent after checks and review. Deployment requires separate authorization.

Use Node.js 24 and npm ci. For behaviour changes, reproduce the failure in a test before fixing it. Run npm test, npm run build and git diff --check. For UI work, compare the same real case before and after on desktop and mobile. Use the owner’s exports from `fixtures/local` or `~/.local/share/armillary-fixtures` in read-only mode. If unavailable, use the public Springfield example. Use fictional cases only in isolated automated tests. Never show them in design previews or handoffs. Use npm run dev and restart the preview after rebuilding. Check motion preferences and the source link after reload.

Keep tracked test fixtures fictional. Keep private exports and screenshots out of Git, Docker and public previews. Never commit real investigations, personal notes, provider keys or workstation files. Keep the prototype independent of live services.

Pass the path to REVIEW.md to the independent reviewer. The reviewer opens that file and checks the proposed revision against it.

Run the browser regression scenarios against a fresh local prototype with playwright-cli. Open the URL printed by npm run dev and run `node web/browser/run.ts checks/browser.ts <session>`. Use a disposable browser profile because the scenarios write synthetic notes.

For the local app browser scenarios, run `npm run build:local` and call `serve({ dir, env: {} })` from `local/http.ts` with a disposable directory. Open the printed address in a fresh named session with `playwright-cli -s=<session> open <address>`. Run `node web/browser/run.ts` to list scenario names, then `node web/browser/run.ts <scenario> <session>` for each scenario in its own disposable session. These scenarios mock the investigation API before submitting a case. Close each session after recording the result.
