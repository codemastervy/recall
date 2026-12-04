import { describe, expect, it } from 'vitest';
import { DAY, MIN, newCard, preview, queue, review } from '../src/lib/srs';
import { streak, validate } from '../src/lib/store';
import { checkAnswer, choices, parseCards } from '../src/lib/text';

const T = Date.UTC(2026, 11, 4, 9);

describe('scheduling', () => {
  it('new cards go through learning steps, then graduate', () => {
    let c = newCard('d', 'q', 'a', T);
    c = review(c, 'good', T);
    expect(c.due - T).toBe(10 * MIN);
    c = review(c, 'good', T);
    expect(c.interval).toBe(1);
    expect(c.due - T).toBe(DAY);
    expect(review(newCard('d', 'q', 'a', T), 'easy', T).interval).toBe(4);
  });
  it('gaps grow with ease, and forgetting sends it back to learning with a lower ease', () => {
    let c = { ...newCard('d', 'q', 'a', T), interval: 10, reps: 3, due: T };
    const good = review(c, 'good', T);
    expect(good.interval).toBe(25);
    expect(review(c, 'hard', T).interval).toBe(12);
    expect(review(c, 'easy', T).interval).toBeGreaterThan(good.interval);
    c = review(c, 'again', T);
    expect(c).toMatchObject({ interval: 0, lapses: 1, ease: 2.3 });
    expect(c.due - T).toBe(MIN);
  });
  it('shows what each button does', () => {
    const c = newCard('d', 'q', 'a', T);
    expect(preview(c, 'again', T)).toBe('1 min');
    expect(preview(c, 'easy', T)).toBe('4 days');
    expect(preview({ ...c, interval: 60, reps: 5, due: T }, 'good', T)).toBe('5 months');
  });
  it('queues due cards first, then a limited number of new ones', () => {
    const due = { ...newCard('d', 'due', 'a', T), reps: 1, interval: 1, due: T - 1 };
    const later = { ...newCard('d', 'later', 'a', T), reps: 1, interval: 5, due: T + DAY };
    const fresh = [1, 2, 3].map((n) => newCard('d', `new${n}`, 'a', T + n));
    expect(queue([later, ...fresh, due], T, 2).map((c) => c.front)).toEqual(['due', 'new1', 'new2']);
  });
});

describe('importing notes', () => {
  it('reads every format', () => {
    const { cards, skipped } = parseCards(
      ['Capital of NZ :: Wellington', 'Big-O of binary search\tO(log n)', 'not a card', '', 'Q: What is a struct?', 'A: A value type', 'that lives on the stack', '', '## Polymorphism', 'Many forms', '', 'One | Two'].join('\n'),
    );
    expect(cards).toEqual([
      { front: 'Capital of NZ', back: 'Wellington' },
      { front: 'Big-O of binary search', back: 'O(log n)' },
      { front: 'What is a struct?', back: 'A value type\nthat lives on the stack' },
      { front: 'Polymorphism', back: 'Many forms\n\nOne | Two' },
    ]);
    expect(skipped).toBe(1);
  });
  it('reads CSV with quotes', () => {
    expect(parseCards('front,back\n"Hello, world","A ""classic"" first program"\nx,').cards).toEqual([{ front: 'Hello, world', back: 'A "classic" first program' }]);
  });
});

describe('checking answers', () => {
  it('is forgiving about case, punctuation, "the" and small typos', () => {
    expect(checkAnswer('wellington', 'Wellington')).toBe('right');
    expect(checkAnswer('the Queue', 'Queue.')).toBe('right');
    expect(checkAnswer('polymorphsim', 'Polymorphism')).toBe('close');
    expect(checkAnswer('stack', 'Queue')).toBe('wrong');
    expect(checkAnswer('', 'x')).toBe('wrong');
  });
  it('accepts any of several answers', () => {
    expect(checkAnswer('colour', 'color / colour')).toBe('right');
    expect(checkAnswer('NZ', 'New Zealand or NZ')).toBe('right');
  });
  it('makes four different choices including the answer', () => {
    const c = choices('a', ['a', 'b', 'c', 'd', 'e', 'b']);
    expect(c).toHaveLength(4);
    expect(new Set(c).size).toBe(4);
    expect(c).toContain('a');
    expect(choices('a', ['a', 'b'])).toHaveLength(2);
  });
});

describe('data', () => {
  it('counts a streak of days', () => {
    const now = new Date(2026, 11, 4, 12).getTime();
    expect(streak({ '2026-12-04': 3, '2026-12-03': 1, '2026-12-02': 9, '2026-11-30': 1 }, now)).toBe(3);
    expect(streak({ '2026-12-03': 1, '2026-12-02': 1 }, now)).toBe(2); // today not started yet
    expect(streak({}, now)).toBe(0);
  });
  it('refuses broken backups', () => {
    expect(() => validate({ decks: [], cards: [{ front: 'x', back: 'y', deckId: 'missing' }] })).toThrow('damaged');
    expect(validate({ decks: [{ id: 'd', name: 'D', created: 1 }], cards: [{ id: 'c', deckId: 'd', front: 'x', back: 'y' }] }).cards[0]).toMatchObject({ ease: 2.5, due: 0 });
  });
});
