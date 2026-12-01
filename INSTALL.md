# Install

## Basic

1. Install [Node.js](https://nodejs.org) 20+.  
2. Open this folder.  
3. Run:

```bash
node bin/tersegate init
node bin/tersegate status
node bin/tersegate prompt "Draft a short update." --no-model
```

Progress list options:

```bash
node bin/tersegate init --goals ROADMAP.md
node bin/tersegate init --goals goals.yaml
node bin/tersegate init --goals github
```

## Optional local server

For people who connect other tools:

```bash
npm test
npm run gate-server
```

Then optional UI runner:

```bash
./start.sh
```

Import `workflow/secure-prompt-gate.json` if you use that UI. Point it at `http://127.0.0.1:8787/v1/gate`.

Demo secret: set `GATE_AUTH_TOKEN` (default `dev-test-token`). Change it for real use.

Stop with Ctrl+C.
