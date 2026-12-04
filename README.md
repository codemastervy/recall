# Recall

Flashcards that show each card again just before you'd forget it, plus practice tests to check you're ready.

**[Try the live demo](https://codemastervy.github.io/recall/)**. Nothing to sign up for; anything you enter stays in your browser.

<p>
  <img src="docs/screenshots/laptop.png" alt="recall on a laptop" width="49%">
  <img src="docs/screenshots/laptop-2.png" alt="Another recall screen on a laptop" width="49%">
</p>
<p align="center"><img src="docs/screenshots/phone.png" alt="recall on a phone" width="280"></p>

- **Decks from your notes:** paste `question :: answer` lines, `Q:` / `A:` pairs, Markdown headings with the answer underneath, CSV, or two columns copied from a spreadsheet or Quizlet.
- **Spaced repetition** (SM-2 style, like Anki): Again / Hard / Good / Easy, with each button showing when you'll see the card next. Keyboard: space, then 1-4.
- **Practice tests:** multiple choice, typed answers or mixed. Typed answers forgive case, punctuation, "the" and small typos, and accept alternatives written as `color / colour`. The weakest cards come up first; anything wrong comes back in your next study session.
- **Progress:** due and new counts per deck, how much is known well, answers today and your streak.
- **Private:** everything is stored in your browser. Back up and restore as a file; export a deck as text.

## Run it

```sh
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # static files in dist/
```
