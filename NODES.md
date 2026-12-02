# Workflow map

File: `workflow/secure-prompt-gate.json`

| Step | Role |
|---|---|
| Webhook | Receives the request |
| Require Sign-In | Checks the secret; unsigned requests stop here |
| Config | Server address |
| Prepare | Passes auth headers and raw body |
| Call | Sends request to the local server |
| Normalize | Reads the reply |
| Mute branch | Silent close for bad probes |
| Respond | Returns the result |

Logic lives in `gate/` and `adk/`, run by `scripts/gate-server.mjs`.
