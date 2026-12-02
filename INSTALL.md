# Install

## Basic

1. Install [Node.js](https://nodejs.org) 20+.  
2. Open this folder.  
3. Run:

```bash
node bin/prompt-refiner init
node bin/prompt-refiner status
node bin/prompt-refiner prompt "Draft a short update." --no-model
```

Progress list options:

```bash
node bin/prompt-refiner init --goals ROADMAP.md
node bin/prompt-refiner init --goals goals.yaml
node bin/prompt-refiner init --goals github
```

## Optional local server

Set a secret first (required):

```bash
export GATE_AUTH_TOKEN='choose-a-long-secret'
npm test
npm run gate-server
```

Optional UI (this computer only):

```bash
export GATE_AUTH_TOKEN='choose-a-long-secret'
./start.sh
```

Import `workflow/secure-prompt-gate.json`. The UI and check server listen on loopback only. Requests without a valid sign-in header are closed silently and never start the check. Set `GATE_PORT` or `N8N_PORT` to pick custom local ports.

Stop with Ctrl+C.
