# What Tersegate is

Tersegate is a free, open-source program that checks your prompts before they go to an AI model. It shortens each one, checks that it is still clear, and only sends it once it passes. The point is to pay for fewer tokens and get the same or better answers.

A saving of 50 to 60 percent is the target, but we have to test it before we promise that number to anyone.

## What it does, step by step

1. You type a prompt the way you always do.  
2. Tersegate stops the prompt before it is sent.  
3. It removes repeated text, extra words, and context the model doesn’t need.  
4. It rates the shorter prompt for clarity, missing details, and tokens saved.  
5. If the prompt fails and the fix is simple, it fixes it on its own at no token cost. If the fix needs a human decision, it shows you the prompt and asks you to approve or edit it.  
6. It checks for passwords, keys, private data, and harmful instructions, and blocks anything unsafe.  
7. It sends the approved prompt to the model.  
8. It records the run and updates your progress number.  

## Where you can use it

- From the command line (most people).  
- Inside code editors and AI agents, through a small local server.  
- Inside programs for people building their own agents.  

All three save to the same record on your computer, so every run is counted once no matter where it came from.

## How you see progress

A single line shows how far along your project is, as a percentage. The number comes from your own goals list (a roadmap file, a goals file, or GitHub issues). Later, you’ll be able to open a full page with details in your browser.

## The complete ideal outcome

A person installs Tersegate in a few minutes and forgets it is there. Every prompt they send costs fewer tokens and gets an answer at least as good as before. No password, key, or private data ever leaves their computer by mistake. They always know how far along their project is, from one line on their screen, with no extra tool to manage.
