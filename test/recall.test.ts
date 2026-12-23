import { describe, expect, it } from 'vitest';
import { DAY, dueOn, forecast, isTrouble, MIN, newCard, preview, queue, review } from '../src/lib/srs';
import { answerCard, daysToTest, empty, newLeft, session, streak, validate, type Data } from '../src/lib/store';
import { checkAnswer, choices, codeParts, exportCards, parseCards, withoutRepeats } from '../src/lib/text';

const T = new Date(2026, 11, 4, 21).getTime(); // nine in the evening

describe('scheduling', () => {
  it('new cards go through learning steps, then graduate', () => {
    let c = newCard('d', 'q', 'a', T);
    c = review(c, 'good', T);
    expect(c.due - T).toBe(10 * MIN);
    c = review(c, 'good', T);
    expect(c.interval).toBe(1);
    expect(c.due).toBe(new Date(2026, 11, 5, 4).getTime()); // ready the next morning, not at nine at night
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
  it('counts the small hours as the day before', () => {
    expect(dueOn(new Date(2026, 11, 5, 1).getTime(), 1)).toBe(new Date(2026, 11, 5, 4).getTime());
    expect(dueOn(new Date(2026, 11, 31, 12).getTime(), 1)).toBe(new Date(2027, 0, 1, 4).getTime());
  });
  it('brings every card back before a test', () => {
    const c = { ...newCard('d', 'q', 'a', T), interval: 30, reps: 5, due: T };
    const test = new Date(2026, 11, 14).getTime();
    expect(review(c, 'good', T, test).due).toBe(new Date(2026, 11, 13, 4).getTime());
    expect(review(c, 'good', T, test).interval).toBe(75); // the real gap is kept for afterwards
    expect(preview(c, 'good', T, test)).toBe('9 days');
    expect(review(c, 'good', T, new Date(2026, 11, 1).getTime()).due).toBe(dueOn(T, 75)); // test already over
  });
  it('spots cards you keep missing, and looks a week ahead', () => {
    expect(isTrouble({ ...newCard('d', 'q', 'a'), lapses: 5 })).toBe(true);
    expect(isTrouble({ ...newCard('d', 'q', 'a'), seen: 10, right: 9 })).toBe(false);
    const at = (due: number) => ({ ...newCard('d', 'q', 'a'), reps: 1, interval: 1, due });
    expect(forecast([at(T - 9 * DAY), at(dueOn(T, 1)), at(dueOn(T, 1)), at(dueOn(T, 6)), at(dueOn(T, 7)), newCard('d', 'n', 'a')], 7, T)).toEqual([1, 2, 0, 0, 0, 0, 1]);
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

describe('more ways in and out', () => {
  it('makes a card for each blank', () => {
    expect(parseCards('The {{mitochondria}} makes {{ATP}}').cards).toEqual([
      { front: 'The _____ makes ATP', back: 'mitochondria' },
      { front: 'The mitochondria makes _____', back: 'ATP' },
    ]);
  });
  it('leaves out cards you already have', () => {
    expect(withoutRepeats([{ front: 'A ', back: 'b' }, { front: 'c', back: 'd' }, { front: 'C', back: 'D' }], [{ front: 'a', back: 'B' }])).toEqual([{ front: 'c', back: 'd' }]);
  });
  it('keeps a code block in one piece', () => {
    const back = '```c\n# not a heading\n\nx :: y;\n```';
    expect(parseCards(`Loop :: ${back}\nNext :: one`)).toEqual({ cards: [{ front: 'Loop', back }, { front: 'Next', back: 'one' }], skipped: 0 });
    expect(parseCards(exportCards([{ front: 'Loop', back }])).cards).toEqual([{ front: 'Loop', back }]);
    expect(checkAnswer('&&', '`&&`')).toBe('right');
  });
  it('exports text that reads back the same', () => {
    const cards = [{ front: 'a', back: 'b' }, { front: 'code', back: 'line 1\nline 2' }, { front: 'C++ :: scope', back: 'yes' }, { front: 'last', back: 'one' }];
    expect(parseCards(exportCards(cards)).cards).toEqual(cards);
  });
  it('finds the code in a card', () => {
    expect(codeParts('Use `x++` or\n```c\nx += 1;\n```')).toEqual([{ kind: 'text', text: 'Use ' }, { kind: 'code', text: 'x++' }, { kind: 'text', text: ' or\n' }, { kind: 'block', text: 'x += 1;' }]);
    expect(codeParts('plain')).toEqual([{ kind: 'text', text: 'plain' }]);
  });
});

describe('studying', () => {
  const make = (p: Partial<Data> = {}, n = 30): Data => ({ ...empty(), decks: [{ id: 'd', name: 'D', created: 1 }, { id: 'e', name: 'E', created: 1 }], cards: [...Array(n)].map((_, i) => ({ ...newCard(i % 2 ? 'd' : 'e', `q${i}`, 'a', i), id: `c${i}` })), settings: { newPerDay: 5 }, ...p });
  it('covers one deck or all of them', () => {
    expect(session(make(), 'd', T)).toHaveLength(5);
    expect(session(make(), null, T)).toHaveLength(10);
  });
  it('counts new cards against the day, once each', () => {
    let d = answerCard(make(), 'c1', 'again', T);
    d = answerCard(d, 'c1', 'good', T);
    expect(newLeft(d, 'd', T)).toBe(4);
    expect(d.log['2026-12-04']).toBe(2);
    expect(newLeft(d, 'd', T + DAY)).toBe(5);
    expect(answerCard(d, 'gone', 'good', T)).toBe(d);
  });
  it('speeds up when a test is close', () => {
    const d = make({ decks: [{ id: 'd', name: 'D', created: 1, test: '2026-12-06' }] }); // 15 new cards, 2 days
    expect(daysToTest(d.decks[0], T)).toBe(2);
    expect(newLeft(d, 'd', T)).toBe(8);
    expect(newLeft(answerCard(d, 'c1', 'good', T), 'd', T)).toBe(7);
    expect(daysToTest(d.decks[0], T + 5 * DAY)).toBeNull();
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
  it.each([
    ['C', 'C#', 'wrong'], ['C++', 'C#', 'wrong'], ['c#', 'C#', 'right'], ['&&', '&&', 'right'], ['||', '&&', 'wrong'], ['5', '-5', 'wrong'], ['-5', '−5', 'right'], ['1', '1/2', 'wrong'], ['1/2', '1/2', 'right'],
    ['10000', '100000', 'wrong'], ['1945', '1954', 'wrong'], ['31', '3.1', 'wrong'], ['O(n^2)', 'O(n²)', 'right'], ['O(n2)', 'O(n^2)', 'wrong'], ['o(log n)', 'O(log n)', 'right'], ['TCP', 'TCP/IP', 'wrong'], ['का', 'की', 'wrong'], ['cafe', 'Café', 'right'], ['colour', 'color/colour', 'right'], ['single responsability principle', 'Single Responsibility Principle', 'close'],
  ])('%s for %s is %s', (typed, answer, want) => expect(checkAnswer(typed, answer)).toBe(want));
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
  it('fills in what is missing', () => {
    const d = validate({ decks: [{ id: 'd', test: 'soon' }], cards: [{ deckId: 'd', front: 'x', back: 'y', due: 'later', ease: null }], log: null, newToday: 'x', settings: { newPerDay: -3 } });
    expect(d.decks[0]).toEqual({ id: 'd', name: 'Deck', created: expect.any(Number) });
    expect(d.cards[0]).toMatchObject({ due: 0, ease: 2.5, id: expect.any(String) });
    expect(d).toMatchObject({ log: {}, settings: { newPerDay: 1 } });
  });
});
