import { useEffect, useState } from 'react';
import { newCard, type Card } from './srs';

export interface Deck {
  id: string;
  name: string;
  created: number;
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

export function validate(x: unknown): Data {
  const d = x as Partial<Data>;
  if (!d || typeof d !== 'object' || !Array.isArray(d.decks) || !Array.isArray(d.cards)) throw new Error("That file isn't a Recall backup.");
  const ids = new Set(d.decks.map((k) => k?.id));
  for (const c of d.cards) if (typeof c?.front !== 'string' || typeof c.back !== 'string' || !ids.has(c.deckId)) throw new Error('A card in that file is damaged.');
  const base = empty();
  return {
    ...base,
    ...d,
    version: 1,
    cards: d.cards.map((c) => ({ ...newCard(c.deckId, c.front, c.back, c.created ?? Date.now()), ...c })),
    settings: { ...base.settings, ...(d.settings ?? {}) },
    log: d.log ?? {},
    newToday: d.newToday ?? base.newToday,
  } as Data;
}

function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return validate(JSON.parse(raw));
  } catch {
    /* start empty */
  }
  return empty();
}

/** Saved on every change; kept in step across tabs. */
export function useData() {
  const [data, setData] = useState<Data>(load);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(data));
  }, [data]);
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key !== KEY || !e.newValue) return;
      try {
        setData(validate(JSON.parse(e.newValue)));
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);
  return [data, setData] as const;
}

/** Days in a row with at least one answer, ending today (or yesterday, if today isn't started yet). */
export function streak(log: Record<string, number>, now = Date.now()) {
  let n = 0;
  let t = now;
  if (!log[dayKey(t)]) t -= 86_400_000;
  while (log[dayKey(t)]) {
    n++;
    t -= 86_400_000;
  }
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
