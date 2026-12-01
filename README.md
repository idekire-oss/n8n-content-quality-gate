# Tersegate

Checks your text before it is sent.

It shortens long requests, checks that they stay clear, blocks passwords and private data, then sends the cleaned text. Records stay on your computer. A small progress % shows how far your project list has moved.

## Start

Needs [Node.js](https://nodejs.org) 20+.

```bash
node bin/tersegate init
node bin/tersegate status
node bin/tersegate prompt "Write a short thank-you note."
```

Practice without sending:

```bash
node bin/tersegate prompt "Write a short thank-you note." --no-model
```

## Steps

1. You enter text.  
2. Extra words are removed.  
3. Clarity is scored.  
4. Simple problems are fixed automatically. Harder ones ask you.  
5. Unsafe content is blocked.  
6. The approved text is sent.  
7. The run is saved and progress updates.  

## More

- Short overview: [`docs/product/ABOUT.md`](docs/product/ABOUT.md)  
- Install details: [`INSTALL.md`](INSTALL.md)  
