import { usePersisted } from './persist';
import { isNew, newCard, queue, review, type Card, type Grade } from './srs';

export interface Deck {
  id: string;
  name: string;
  created: number;
  /** Day of a test on this deck. */
  test?: string;
}
export interface Data {
  version: 1;
  decks: Deck[];
  cards: Card[];
  /** Answers given per day ("YYYY-MM-DD" -> count), and new cards started per day per deck. */
  log: Record<string, number>;
  newToday: { day: string; byDeck: Record<string, number> };
  settings: { newPerDay: number };
}

const KEY = 'recall.v1';
export const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function empty(): Data {
  return { version: 1, decks: [], cards: [], log: {}, newToday: { day: dayKey(), byDeck: {} }, settings: { newPerDay: 20 } };
}

const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const num = (x: unknown, or: number, min = 0, max = Number.MAX_SAFE_INTEGER) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : or);
const counts = (x: unknown) => Object.fromEntries(Object.entries(obj(x)).filter((e): e is [string, number] => typeof e[1] === 'number' && e[1] > 0));
export const isDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && dayKey(new Date(`${x}T12:00:00`).getTime()) === x;

/** Checks a backup (or what's stored). Gaps are filled in; a card or deck that can't be read stops it, with a readable error. */
export function validate(x: unknown): Data {
  const d = obj(x) as Partial<Data>;
  if (!Array.isArray(d.decks) || !Array.isArray(d.cards)) throw new Error("That file isn't a Recall backup.");
  const now = Date.now();
  const decks = d.decks.map((k): Deck => {
    if (typeof k?.id !== 'string') throw new Error('A deck in that file is damaged.');
    return { id: k.id, name: typeof k.name === 'string' ? k.name : 'Deck', created: num(k.created, now), ...(isDay(k.test) ? { test: k.test } : {}) };
  });
  const ids = new Set(decks.map((k) => k.id));
  const cards = d.cards.map((c): Card => {
    if (typeof c?.front !== 'string' || typeof c.back !== 'string' || !ids.has(c.deckId)) throw new Error('A card in that file is damaged.');
    const n = newCard(c.deckId, c.front, c.back, num(c.created, now));
    return { ...n, id: typeof c.id === 'string' ? c.id : n.id, due: num(c.due, 0), interval: num(c.interval, 0, 0, 3650), ease: num(c.ease, n.ease, 1.3, 10), reps: num(c.reps, 0), lapses: num(c.lapses, 0), seen: num(c.seen, 0), right: num(c.right, 0) };
  });
  const base = empty();
  const t = obj(d.newToday);
  return {
    version: 1,
    decks,
    cards,
    log: counts(d.log),
    newToday: isDay(t.day) ? { day: t.day, byDeck: counts(t.byDeck) } : base.newToday,
    settings: { newPerDay: num(obj(d.settings).newPerDay, 20, 1, 9999) },
  };
}

/** Saved on every change; kept in step across tabs. */
export const useData = () => usePersisted(KEY, validate, empty);

// ---------- studying ----------

/** Whole days until a deck's test: 0 on the day, null if there isn't one coming up. */
export function daysToTest(deck: Deck | undefined, now = Date.now()): number | null {
  if (!deck?.test) return null;
  const n = Math.round((Date.parse(deck.test) - Date.parse(dayKey(now))) / 86_400_000);
  return n >= 0 ? n : null;
}
export const testStart = (deck?: Deck) => (deck?.test ? new Date(`${deck.test}T00:00:00`).getTime() : undefined);

/** New cards still to come today. With a test coming up, enough a day to have met them all the day before it. */
export function newLeft(data: Data, deckId: string, now = Date.now()): number {
  const used = data.newToday.day === dayKey(now) ? (data.newToday.byDeck[deckId] ?? 0) : 0;
  const days = daysToTest(data.decks.find((d) => d.id === deckId), now);
  const unseen = data.cards.filter((c) => c.deckId === deckId && isNew(c)).length;
  const needed = days === null ? 0 : Math.ceil((unseen + used) / Math.max(1, days));
  return Math.max(0, Math.max(data.settings.newPerDay, needed) - used);
}

/** What to study now, in one deck or (null) all of them: everything due first, then new cards. */
export function session(data: Data, deckId: string | null, now = Date.now()): Card[] {
  const decks = data.decks.filter((d) => deckId === null || d.id === deckId);
  const all = decks.flatMap((d) => queue(data.cards.filter((c) => c.deckId === d.id), now, newLeft(data, d.id, now)));
  return [...all.filter((c) => !isNew(c)).sort((a, b) => a.due - b.due), ...all.filter(isNew)];
}

/** Record an answer: the card's new schedule, today's count, and today's new cards. */
export function answerCard(d: Data, id: string, g: Grade, now = Date.now()): Data {
  const card = d.cards.find((c) => c.id === id);
  if (!card) return d;
  const today = dayKey(now);
  const byDeck = d.newToday.day === today ? d.newToday.byDeck : {};
  return {
    ...d,
    cards: d.cards.map((c) => (c.id === id ? review(c, g, now, testStart(d.decks.find((k) => k.id === card.deckId))) : c)),
    log: { ...d.log, [today]: (d.log[today] ?? 0) + 1 },
    newToday: isNew(card) ? { day: today, byDeck: { ...byDeck, [card.deckId]: (byDeck[card.deckId] ?? 0) + 1 } } : d.newToday,
  };
}

/** Days in a row with at least one answer, ending today (or yesterday, if today isn't started yet). */
export function streak(log: Record<string, number>, now = Date.now()) {
  // step by calendar day: a day is 23 or 25 hours long when the clocks change
  const at = (back: number) => {
    const d = new Date(now);
    return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back, 12).getTime());
  };
  const from = log[at(0)] ? 0 : 1;
  let n = 0;
  while (log[at(from + n)]) n++;
  return n;
}

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SAMPLE = `Q: What does SRP stand for in object-oriented design?
A: Single Responsibility Principle

Q: In C#, what keyword lets a subclass replace a base method?
A: override

Big-O of binary search :: O(log n)
Big-O of looking up a key in a hash table (average) :: O(1)
Which collection in C# keeps items in first-in, first-out order? :: Queue
What does a stack's Pop() return? :: The most recently pushed item
What is encapsulation? :: Keeping an object's data private and only changing it through its methods
Value type or reference type: a C# struct? :: Value type
`;
