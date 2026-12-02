# ADK Prompt Refiner

Checks your text before it is sent.

It ingests the request, reads local project context, shortens the text, checks clarity, blocks passwords and private data, then sends the cleaned text. Records stay on your computer. A progress % shows how far your project list has moved.

## Start

Needs [Node.js](https://nodejs.org) 20+.

```bash
node bin/prompt-refiner init
node bin/prompt-refiner status
node bin/prompt-refiner prompt "Write a short thank-you note."
```

Practice without sending:

```bash
node bin/prompt-refiner prompt "Write a short thank-you note." --no-model
```

## Steps

1. Ingest the text.  
2. Read local context.  
3. Shorten and score.  
4. Retry simple fixes in a short loop, or ask you when needed.  
5. Block unsafe content.  
6. Send the approved text.  
7. Save the run and update progress.  

## More

- Overview: [`docs/product/ABOUT.md`](docs/product/ABOUT.md)  
- Install: [`INSTALL.md`](INSTALL.md)  
