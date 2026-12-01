# Tersegate

**A free helper that checks your AI prompts before they are sent.**

It shortens wordy prompts, checks that they still make sense, blocks unsafe content (like passwords), and only then lets the message go to the AI. You keep working the same way — Tersegate sits quietly in the middle and helps you spend less on AI usage.

We’re aiming for about **half the usual cost** on many prompts. We’re still measuring that carefully, so we won’t promise an exact number until the tests are public and clear.

![Setup](docs/product/tersegate-setup-flow.jpg)

![Every prompt](docs/product/tersegate-every-prompt-flow.jpg)

## What it does (in plain words)

1. You type a prompt like you always do.
2. Tersegate pauses it before it goes out.
3. It removes repeated or unnecessary wording.
4. It rates whether the shorter version is still clear.
5. If a small fix is enough, it fixes that itself (no AI cost).
6. If a human decision is needed, it asks you to approve or edit.
7. It checks for passwords, keys, private data, and harmful instructions.
8. It sends the approved prompt to the AI.
9. It saves a record on your computer and updates your progress %.

## Who it’s for

- **Solo workers** who use AI all day and want a lower bill  
- **Small teams** who need a safety net so client secrets don’t leak  
- **Builders of AI agents** who send many prompts and want less waste  
- **Leads** who want one simple progress number tied to their goals list  

## Try it (3 steps)

You need [Node.js](https://nodejs.org) installed (version 20 or newer).

```bash
node bin/tersegate init
node bin/tersegate status
node bin/tersegate prompt "Summarize onboarding for new support agents in three bullets."
```

- `init` — one-time setup  
- `status` — shows how far along your project is (as a %)  
- `prompt` — runs your text through Tersegate  

To practice **without** sending anything to an AI model:

```bash
node bin/tersegate prompt "Draft a short thank-you note." --no-model
```

## How you see progress

After setup, Tersegate shows a single status line with your project progress, for example:

```text
tersegate  25%  (1/4 · ROADMAP.md)
```

That number comes from your own goals list (`ROADMAP.md`, a goals file, or GitHub issues). No separate tracker to maintain.

## Privacy

Checks and logs stay on **your computer**. The goal is that passwords, keys, and private data do not leave by mistake.

## For developers (optional)

Advanced install, automation (n8n), and security details live in [`INSTALL.md`](INSTALL.md).  
Product design notes: [`docs/superpowers/specs/2026-12-01-tersegate-product-design.md`](docs/superpowers/specs/2026-12-01-tersegate-product-design.md).

## Honest limits

- The “rating” step can use a little cost of its own; real savings = what we cut minus that.  
- Auto-fixes only handle simple problems. Anything tricky asks you.  
- We won’t publish a hard savings promise until more open tests say we’re ready.  
