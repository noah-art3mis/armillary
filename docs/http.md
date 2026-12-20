# Test Streamable HTTP locally

This private adapter listens on IPv4 loopback and is for testing with fictional data only. Public release requires HTTPS, approved identity and approved storage.

Using Node.js 24, run `npm ci && npm run build`. Set these environment variables outside the repository before starting the adapter with `node mcp/http.js`.

- `ARMILLARY_HTTP_DIR` is an absolute path to a private directory dedicated to this test. Each account gets a subdirectory with its own SQLite database.
- `ARMILLARY_ACCOUNTS` is a JSON object mapping stable account names (lowercase ASCII letters, digits, underscores and hyphens) to unique random bearer tokens. Keep tokens out of logs and source control. To rotate a token, replace it and restart the process. Never reassign an account name because the next holder would inherit its data.
- `PORT` is optional. If omitted, the operating system picks a free port.

Connect a local MCP client to the printed URL and send `Authorization: Bearer <token>` on every POST. The adapter rejects any request with an `Origin` header. Any trusted local gateway must use the printed host and port, select credentials from the authenticated identity and never forward caller-supplied credentials.

Run three checks to verify denial, reconnect and account boundaries.

- Send a POST without credentials and another with an invalid token. Both should return HTTP 401.
- Start an investigation, reconnect with the same token and call `read_session` with the saved ID to check that it survived.
- Try the same ID with another account and confirm it cannot read the investigation.
