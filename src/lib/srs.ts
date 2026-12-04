/**
 * Spaced repetition, SM-2 style (the scheme Anki grew from), in whole days.
 * New cards step through short learning intervals first; after that each review multiplies the gap by the
 * card's ease, which goes down when you struggle and up when it's easy.
 */

export type Grade = 'again' | 'hard' | 'good' | 'easy';

export interface Card {
  id: string;
  deckId: string;
  front: string;
  back: string;
  created: number;
  /** Next review, unix ms. 0 = new, never studied. */
  due: number;
  /** Days between reviews once learnt. */
  interval: number;
  ease: number;
  reps: number;
  lapses: number;
  /** Times answered, and times right, for the stats. */
  seen: number;
  right: number;
}

export const MIN = 60_000;
export const DAY = 86_400_000;
const LEARNING_STEPS = [MIN, 10 * MIN];
const START_EASE = 2.5;

export function newCard(deckId: string, front: string, back: string, now = Date.now()): Card {
  return { id: crypto.randomUUID(), deckId, front, back, created: now, due: 0, interval: 0, ease: START_EASE, reps: 0, lapses: 0, seen: 0, right: 0 };
}

export const isNew = (c: Card) => c.reps === 0 && c.due === 0;
export const isLearning = (c: Card) => c.interval === 0 && !isNew(c);

/** The card after answering it. */
export function review(c: Card, g: Grade, now = Date.now()): Card {
  const right = g !== 'again';
  const base = { ...c, seen: c.seen + 1, right: c.right + (right ? 1 : 0) };
  if (c.interval === 0) {
    // learning: again restarts, good moves a step, easy graduates straight away
    const step = c.reps;
    if (g === 'again') return { ...base, reps: 0, due: now + LEARNING_STEPS[0]! };
    if (g === 'hard') return { ...base, due: now + (LEARNING_STEPS[step] ?? LEARNING_STEPS[1]!) };
    if (g === 'easy' || step + 1 >= LEARNING_STEPS.length) {
      const interval = g === 'easy' ? 4 : 1;
      return { ...base, reps: step + 1, interval, due: now + interval * DAY };
    }
    return { ...base, reps: step + 1, due: now + LEARNING_STEPS[step + 1]! };
  }
  if (g === 'again') {
    // forgotten: back to learning, with a lower ease
    return { ...base, interval: 0, reps: 0, lapses: c.lapses + 1, ease: Math.max(1.3, c.ease - 0.2), due: now + LEARNING_STEPS[0]! };
  }
  const late = Math.max(0, (now - c.due) / DAY); // reviewing late and still knowing it counts for more
  const ease = Math.max(1.3, c.ease + (g === 'hard' ? -0.15 : g === 'easy' ? 0.15 : 0));
  const raw = g === 'hard' ? c.interval * 1.2 : g === 'good' ? (c.interval + late / 2) * ease : (c.interval + late) * ease * 1.3;
  const interval = Math.min(3650, Math.max(c.interval + 1, Math.round(raw)));
  return { ...base, reps: c.reps + 1, ease, interval, due: now + interval * DAY };
}

/** "1 min", "10 min", "4 days", "2.1 months": what each button would do, shown on the button. */
export function preview(c: Card, g: Grade, now = Date.now()): string {
  const ms = review(c, g, now).due - now;
  if (ms < 60 * MIN) return `${Math.round(ms / MIN)} min`;
  if (ms < DAY) return `${Math.round(ms / (60 * MIN))} h`;
  const d = ms / DAY;
  if (d < 31) return `${Math.round(d)} day${Math.round(d) === 1 ? '' : 's'}`;
  if (d < 365) return `${(d / 30).toFixed(1).replace(/\.0$/, '')} months`;
  return `${(d / 365).toFixed(1).replace(/\.0$/, '')} years`;
}

/** Cards to study now: due reviews and learning cards first, then up to `newLimit` new ones. */
export function queue(cards: Card[], now = Date.now(), newLimit = 20): Card[] {
  const due = cards.filter((c) => !isNew(c) && c.due <= now).sort((a, b) => a.due - b.due);
  const fresh = cards.filter(isNew).sort((a, b) => a.created - b.created).slice(0, Math.max(0, newLimit));
  return [...due, ...fresh];
}

/** How well a deck is known: share of cards past learning with a gap of 21+ days. */
export function mastery(cards: Card[]) {
  if (!cards.length) return 0;
  return cards.filter((c) => c.interval >= 21).length / cards.length;
}
