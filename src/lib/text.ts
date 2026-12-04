/**
 * Turning pasted notes into cards, and checking typed answers.
 */

export interface Pair {
  front: string;
  back: string;
}

/**
 * Accepts, one card per line or block:
 * - `question :: answer`, `question | answer`, or a tab between them (spreadsheets and Quizlet exports)
 * - `Q: question` followed by `A: answer` (answers can run over several lines)
 * - Markdown: `## question` followed by the answer as its body
 * - CSV with a "front,back" style header row
 */
export function parseCards(text: string): { cards: Pair[]; skipped: number } {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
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
  return { cards, skipped };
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

const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/^(the|a|an)\s+/, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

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

/**
 * Is a typed answer right? Ignores case, accents, punctuation and a leading "the"; allows a small typo
 * (1 letter in 6); and accepts any one of several answers separated by "/" or ";" or " or ".
 */
export function checkAnswer(typed: string, answer: string): 'right' | 'close' | 'wrong' {
  const t = normalise(typed);
  if (!t) return 'wrong';
  const options = [answer, ...answer.split(/\s*(?:\/|;|\bor\b)\s*/i)].map(normalise).filter(Boolean);
  if (options.includes(t)) return 'right';
  const best = Math.min(...options.map((o) => distance(t, o) / Math.max(o.length, 1)));
  return best <= 1 / 6 ? 'close' : 'wrong';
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
  const pool = shuffle([...new Set(others.filter((o) => normalise(o) !== normalise(answer)))], rand).slice(0, 3);
  return shuffle([answer, ...pool], rand);
}
