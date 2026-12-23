# Recall

Flashcards that show each card again just before you'd forget it, plus practice tests to check you're ready.

**[Open the app](https://codemastervy.github.io/recall/)**. It's the full app, not a demo: nothing to sign up for, and everything you enter is saved in your browser on your device.

<p>
  <img src="docs/screenshots/laptop.png" alt="recall on a laptop" width="49%">
  <img src="docs/screenshots/laptop-2.png" alt="Another recall screen on a laptop" width="49%">
</p>
<p align="center"><img src="docs/screenshots/phone.png" alt="recall on a phone" width="280"></p>

- **Decks from your notes:** paste `question :: answer` lines, `Q:` / `A:` pairs, Markdown headings with the answer underneath, fill-in-the-blank sentences (`The {{mitochondria}} makes energy`), CSV, or two columns copied from a spreadsheet or Quizlet.
- **Spaced repetition** (SM-2 style, like Anki): Again / Hard / Good / Easy, with each button showing when you'll see the card next. Keyboard: space, then 1-4, and U to undo. Study one deck or everything at once, and fix a card while you're on it.
- **Got a test coming up?** Set its date and Recall spreads the new cards out so you've met them all, and shows every card again before the day.
- **Made for code too:** `C#` isn't `C++`, `-5` isn't `5`, and text in backticks shows as code.
- **Practice tests:** multiple choice, typed answers or mixed. Typed answers forgive case, punctuation, "the" and small typos, and accept alternatives written as `color / colour`. You can overrule the marking. The weakest cards come up first; anything wrong comes back in your next study session.
- **Progress:** due and new counts per deck, how much is known well, answers today, your streak, the week ahead, and the cards you keep missing.
- **Private:** everything is stored in your browser, and it opens without a connection. Back up and restore as a file; export a deck as text.

## Sync across devices (optional, not switched on)

A Cloudflare Worker with passkey sign-in and a D1 database is ready in `worker/`, and the app side is in `src/cloud/`. It stays off until you deploy the Worker and set one repo variable. See [docs/CLOUD.md](docs/CLOUD.md).

## Run it

```sh
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # static files in dist/
```
