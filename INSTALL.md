# Install n8n + Ollama

Local only. No paid APIs. No Docker required.

## 0. Check what you already have

```bash
node -v
ollama -v
```

Need:

- Node.js 20+ (22 or 24 is fine)
- Ollama
- n8n via `npx` (no global install)

Tested with Node 22+ and Ollama 0.32+ with `llama3.2`.

---

## Windows

1. Install Node LTS from https://nodejs.org
2. Install Ollama from https://ollama.com/download
3. Open PowerShell:

```powershell
ollama pull llama3.2
ollama list
```

4. From this folder:

```powershell
npm run smoke
.\start.ps1
```

5. Browser: http://localhost:5678  
   First run: create a local owner account. Do not use a real email in public screenshots.

6. In n8n: **⋯ → Import from File** → `workflow/content-quality-gate.json`  
   Open **Config** and set `outputDir` to the absolute path of `data/processed`  
   Open **Webhook** → copy the test URL  
   Toggle the workflow **Active** for the production webhook URL

---

## macOS

```bash
brew install node
brew install ollama
ollama pull llama3.2
chmod +x start.sh
node scripts/smoke-test.mjs
./start.sh
```

Then import `workflow/content-quality-gate.json` as on Windows.

---

## Linux (Debian/Ubuntu)

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
curl -fsSL https://ollama.com/install.sh | sh
ollama pull llama3.2
chmod +x start.sh
node scripts/smoke-test.mjs
./start.sh
```

If Ollama is a systemd service, skip `ollama serve`. Confirm:

```bash
curl -s http://127.0.0.1:11434/api/tags
```

---

## Optional models

Default in the workflow **Config** node is `llama3.2` (small, fast, good for demos).

```bash
ollama pull llama3.2
ollama pull gemma2:2b
ollama pull gemma2:9b
```

Change **Config → model** to match `ollama list`. Do not use a 26B model for a client demo unless you have the RAM.

---

## n8n file access (n8n 2.x)

`start.ps1` / `start.sh` set:

```
N8N_RESTRICT_FILE_ACCESS_TO=<this-folder>/data
N8N_USER_FOLDER=<this-folder>/.n8n
N8N_SECURE_COOKIE=false
N8N_PORT=5678
```

Audit files write to `data/processed/`. If you start n8n some other way and writes fail, set `N8N_RESTRICT_FILE_ACCESS_TO` to that `data` directory.

---

## Stop

- n8n: Ctrl+C in the terminal
- Ollama on Windows: system tray → Quit Ollama, or leave it running
