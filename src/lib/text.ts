/**
 * Turning pasted notes into cards, and checking typed answers.
 */

export interface Pair {
  front: string;
  back: string;
}

/** Stands in for a line break inside a ``` block while the lines are being read. */
const BREAK = '\u0001';

/**
 * Accepts, one card per line or block:
 * - `question :: answer`, `question | answer`, or a tab between them (spreadsheets and Quizlet exports)
 * - `Q: question` followed by `A: answer` (answers can run over several lines)
 * - Markdown: `## question` followed by the answer as its body
 * - `The {{mitochondria}} makes energy`: fill in the blank, one card per blank
 * - CSV with a "front,back" style header row
 */
export function parseCards(text: string): { cards: Pair[]; skipped: number } {
  // a ``` block stays in one piece, whatever is inside it
  const lines = text
    .replace(/\r\n?/g, '\n')
    .replace(/```[\s\S]*?```/g, (code) => code.replace(/\n/g, BREAK))
    .split('\n');
  const cards: Pair[] = [];
  let skipped = 0;
  let pending: { front: string; back: string[]; kind: 'qa' | 'md' } | null = null;
  const flush = () => {
    if (!pending) return;
    const back = pending.back.join('\n').trim();
    if (pending.front && back) cards.push({ front: pending.front, back });
    else skipped++;
    pending = null;
  };
  const csv = /^\s*"?(front|question|term)"?\s*,\s*"?(back|answer|definition)"?\s*$/i.test(lines[0] ?? '');
  for (const [i, raw] of lines.entries()) {
    const line = raw.trimEnd();
    if (csv) {
      if (i === 0 || !line.trim()) continue;
      const cols = splitCsv(line);
      if (cols.length >= 2 && cols[0]!.trim() && cols[1]!.trim()) cards.push({ front: cols[0]!.trim(), back: cols[1]!.trim() });
      else skipped++;
      continue;
    }
    const q = line.match(/^\s*(?:Q|Question)\s*[:.)]\s*(.+)$/i);
    const a = line.match(/^\s*(?:A|Answer)\s*[:.)]\s*(.*)$/i);
    const h = line.match(/^\s*#{1,6}\s+(.+)$/);
    if (q || h) {
      flush();
      pending = { front: (q ?? h)![1]!.trim(), back: [], kind: q ? 'qa' : 'md' };
      continue;
    }
    if (a && pending?.kind === 'qa') {
      pending.back.push(a[1]!);
      continue;
    }
    if (pending) {
      if (!line.trim() && pending.kind === 'qa' && pending.back.length) flush();
      else pending.back.push(line);
      continue;
    }
    if (!line.trim()) continue;
    const blanks = cloze(line);
    if (blanks.length) {
      cards.push(...blanks);
      continue;
    }
    const sep = line.includes('::') ? '::' : line.includes('\t') ? '\t' : line.includes(' | ') ? ' | ' : null;
    if (!sep) {
      skipped++;
      continue;
    }
    const at = line.indexOf(sep);
    const front = line.slice(0, at).trim();
    const back = line.slice(at + sep.length).trim();
    if (front && back) cards.push({ front, back });
    else skipped++;
  }
  flush();
  const open = (t: string) => t.replaceAll(BREAK, '\n');
  return { cards: cards.map((c) => ({ front: open(c.front), back: open(c.back) })), skipped };
}

/** "The {{mitochondria}} makes {{ATP}}" -> a card for each blank, with the others filled in. */
export function cloze(line: string): Pair[] {
  const parts = [...line.matchAll(/\{\{(.+?)\}\}/g)];
  return parts.map((m) => ({
    front: line.replace(/\{\{(.+?)\}\}/g, (whole, word: string, at: number) => (at === m.index ? '_____' : (void whole, word))).trim(),
    back: m[1]!.trim(),
  }));
}

/** Leave out cards the deck already has, and repeats within the paste. */
export function withoutRepeats(pairs: Pair[], existing: Pair[]): Pair[] {
  const id = (p: Pair) => `${plain(p.front)}\n${plain(p.back)}`;
  const seen = new Set(existing.map(id));
  return pairs.filter((p) => !seen.has(id(p)) && !!seen.add(id(p)));
}

/** Text that `parseCards` reads back as the same cards. */
export function exportCards(cards: Pair[]): string {
  return cards
    .map((c) => {
      const simple = !/\n|::|\{\{/.test(c.front + c.back) && !/^\s*(#|(q|question|a|answer)\s*[:.)])/i.test(c.front);
      return simple ? `${c.front} :: ${c.back}` : `\nQ: ${c.front.replace(/\s*\n\s*/g, ' ')}\nA: ${c.back.includes('```') ? c.back : c.back.replace(/\n\s*\n/g, '\n')}\n`;
    })
    .join('\n');
}

/** Split into plain text, `inline code` and ``` blocks, for showing code as code. */
export function codeParts(text: string): { kind: 'text' | 'code' | 'block'; text: string }[] {
  const out: { kind: 'text' | 'code' | 'block'; text: string }[] = [];
  let at = 0;
  for (const m of text.matchAll(/```[^\n`]*\n?([\s\S]+?)\n?```|`([^`\n]+)`/g)) {
    if (m.index > at) out.push({ kind: 'text', text: text.slice(at, m.index) });
    out.push(m[1] !== undefined ? { kind: 'block', text: m[1] } : { kind: 'code', text: m[2]! });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ kind: 'text', text: text.slice(at) });
  return out;
}

function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

const plain = (s: string) => s.replace(/`/g, '').replace(/²/g, '^2').replace(/³/g, '^3').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').normalize('NFC').replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim();
const normalise = (s: string) =>
  plain(s)
    .replace(/^(the|a|an)\s+/, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
/** The parts of an answer where punctuation carries meaning: C# or C++, -5, 3.14, x^2, a <= b, &&. */
const symbols = (s: string) => (plain(s).match(/[+#*^<>=|]|&&|!(?==)|(?:^|[\s(=<>^])-(?=\d)|\.(?=\d)|\d+/g) ?? []).map((x) => x.trim()).join(' ');

function distance(a: string, b: string) {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length]!;
}

/** "color / colour" or "New Zealand or NZ" is two answers. "1/2", "km/h" and "TCP/IP" are one. */
function alternatives(answer: string): string[] {
  return [answer, ...answer.split(/\s+\/\s+|\s*;\s*|\s+or\s+/i).flatMap((x) => (/^[\p{L} ]{4,}(\/[\p{L} ]{4,})+$/u.test(x) ? x.split('/') : [x]))].map((x) => x.trim()).filter(Boolean);
}

/**
 * Is a typed answer right? Ignores case, accents, punctuation and a leading "the"; allows a small typo
 * (1 letter in 6) in words, but never in numbers or symbols; and accepts any one of several answers.
 */
export function checkAnswer(typed: string, answer: string): 'right' | 'close' | 'wrong' {
  if (!typed.trim()) return 'wrong';
  let best: 'close' | 'wrong' = 'wrong';
  for (const o of alternatives(answer)) {
    if (plain(typed) === plain(o)) return 'right';
    if (symbols(typed) !== symbols(o)) continue;
    const [t, want] = [normalise(typed), normalise(o)];
    if (!t || !want) continue;
    if (t === want) return 'right';
    if (distance(t, want) / want.length <= 1 / 6) best = 'close';
  }
  return best;
}

/** Shuffle with an optional seed (tests). */
export function shuffle<T>(xs: T[], rand = Math.random): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Four choices for a multiple-choice question: the right answer and three others from the same deck. */
export function choices(answer: string, others: string[], rand = Math.random): string[] {
  const pool = shuffle([...new Set(others.filter((o) => plain(o) !== plain(answer)))], rand).slice(0, 3);
  return shuffle([answer, ...pool], rand);
}
