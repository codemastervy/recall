import { useEffect, useMemo, useRef, useState } from 'react';
import { forecast, isNew, isTrouble, mastery, newCard, preview, type Card, type Grade } from './lib/srs';
import { answerCard, dayKey, daysToTest, download, isDay, newLeft, SAMPLE, session, streak, testStart, useData, validate, type Data, type Deck } from './lib/store';
import { checkAnswer, choices, codeParts, exportCards, parseCards, shuffle, withoutRepeats, type Pair } from './lib/text';

type View = { name: 'home' } | { name: 'study'; deckId: string } | { name: 'studyAll' } | { name: 'test'; deckId: string } | { name: 'deck'; deckId: string } | { name: 'settings' };
type SetData = ReturnType<typeof useData>[1];

const btn = 'h-11 rounded-lg px-4 font-medium';
const primary = `${btn} bg-accent text-paper font-semibold`;
const ghost = `${btn} border border-line hover:border-accent`;

/** Card text, with `code` and ``` blocks set as code. */
function Text({ children, className = '' }: { children: string; className?: string }) {
  return (
    <div className={`break-words whitespace-pre-line ${className}`}>
      {codeParts(children).map((p, i) =>
        p.kind === 'text' ? (
          p.text
        ) : p.kind === 'code' ? (
          <code key={i} className="rounded bg-paper px-1.5 py-0.5 font-mono text-[0.9em]">
            {p.text}
          </code>
        ) : (
          <pre key={i} className="my-2 overflow-x-auto rounded-lg bg-paper p-3 text-left font-mono text-sm whitespace-pre">
            {p.text}
          </pre>
        ),
      )}
    </div>
  );
}
const testText = (n: number | null) => (n === null ? '' : n === 0 ? 'Test today' : n === 1 ? 'Test tomorrow' : `Test in ${n} days`);

export function App() {
  const [data, setData] = useData();
  const [view, setView] = useState<View>({ name: 'home' });
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);
  const deck = 'deckId' in view ? data.decks.find((d) => d.id === view.deckId) : undefined;
  return (
    <div className="mx-auto max-w-4xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-16 sm:px-6">
      <header className="flex items-center justify-between gap-3 py-4">
        <button onClick={() => setView({ name: 'home' })} className="text-2xl font-bold tracking-tight">
          Recall
        </button>
        {view.name === 'home' ? (
          <button onClick={() => setView({ name: 'settings' })} className="h-11 px-2 text-sm text-muted hover:text-ink">
            Settings
          </button>
        ) : (
          <button onClick={() => setView({ name: 'home' })} className="h-11 px-2 text-sm text-muted hover:text-ink">
            ← All decks
          </button>
        )}
      </header>
      {view.name === 'home' && <Home data={data} setData={setData} go={setView} />}
      {view.name === 'study' && deck && <Study deckId={deck.id} data={data} setData={setData} done={() => setView({ name: 'home' })} />}
      {view.name === 'studyAll' && <Study deckId={null} data={data} setData={setData} done={() => setView({ name: 'home' })} />}
      {view.name === 'test' && deck && <Test deck={deck} data={data} setData={setData} done={() => setView({ name: 'home' })} />}
      {view.name === 'deck' && deck && <DeckEditor deck={deck} data={data} setData={setData} gone={() => setView({ name: 'home' })} go={setView} />}
      {view.name === 'settings' && <Settings data={data} setData={setData} />}
    </div>
  );
}

function Home({ data, setData, go }: { data: Data; setData: SetData; go: (v: View) => void }) {
  const now = Date.now();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const today = data.log[dayKey()] ?? 0;
  const days = streak(data.log);
  const all = session(data, null, now).length;
  const ahead = forecast(data.cards, 7, now);
  const create = (n: string, text?: string) => {
    const deck: Deck = { id: crypto.randomUUID(), name: n, created: Date.now() };
    const cards = text ? parseCards(text).cards.map((p) => newCard(deck.id, p.front, p.back)) : [];
    setData((d) => ({ ...d, decks: [...d.decks, deck], cards: [...d.cards, ...cards] }));
    return deck;
  };
  return (
    <div className="space-y-6">
      {data.decks.length > 0 && (
        <p className="text-muted">
          {today ? `${today} answered today` : 'Nothing studied yet today'}
          {days > 1 && ` · ${days}-day streak`}
        </p>
      )}
      {data.decks.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line p-8 text-center">
          <h2 className="text-xl font-semibold">Learn anything, a few minutes a day</h2>
          <p className="mx-auto mt-2 max-w-lg text-muted">
            Make a deck, paste your notes as questions and answers, and Recall shows each card again just before you'd forget it. Practice tests check you're ready.
          </p>
          <button onClick={() => go({ name: 'deck', deckId: create('Example: programming basics', SAMPLE).id })} className={`${ghost} mt-5`}>
            Try an example deck
          </button>
        </div>
      )}
      {data.decks.length > 1 && all > 0 && (
        <button onClick={() => go({ name: 'studyAll' })} className={primary}>
          Study everything ({all})
        </button>
      )}
      <ul className="grid gap-3 sm:grid-cols-2">
        {data.decks.map((d) => {
          const cards = data.cards.filter((c) => c.deckId === d.id);
          const due = cards.filter((c) => !isNew(c) && c.due <= now).length;
          const fresh = Math.min(cards.filter(isNew).length, newLeft(data, d.id));
          const m = mastery(cards);
          return (
            <li key={d.id} className="flex flex-col rounded-xl border border-line bg-card p-4">
              <button onClick={() => go({ name: 'deck', deckId: d.id })} className="text-left">
                <h3 className="font-semibold">{d.name || 'Untitled'}</h3>
                {daysToTest(d, now) !== null && <p className="text-sm font-medium text-late">{testText(daysToTest(d, now))}</p>}
                <p className="text-sm text-muted">
                  {cards.length} cards · <span className={due ? 'font-medium text-accent' : ''}>{due} due</span> · {fresh} new
                </p>
              </button>
              <div className="mt-3 h-1.5 rounded-full bg-accent-soft" title={`${Math.round(m * 100)}% known well`}>
                <div className="h-1.5 rounded-full bg-accent" style={{ width: `${m * 100}%` }} />
              </div>
              <p className="mt-1 text-xs text-muted">{Math.round(m * 100)}% known well</p>
              <div className="mt-3 flex gap-2">
                <button disabled={!due && !fresh} onClick={() => go({ name: 'study', deckId: d.id })} className={`${primary} flex-1 disabled:opacity-40`}>
                  {due || fresh ? `Study ${due + fresh}` : 'All done'}
                </button>
                <button disabled={cards.length < 2} onClick={() => go({ name: 'test', deckId: d.id })} className={`${ghost} disabled:opacity-40`}>
                  Test
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {naming ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            go({ name: 'deck', deckId: create(name.trim()).id });
          }}
          className="flex gap-2"
        >
          <input autoFocus aria-label="Deck name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Deck name, e.g. Biology 101 test 2" maxLength={80} className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-card px-3" />
          <button className={primary}>Create</button>
        </form>
      ) : (
        <button onClick={() => setNaming(true)} className={ghost}>
          + New deck
        </button>
      )}
      {ahead.some(Boolean) && (
        <section className="rounded-xl border border-line bg-card p-4">
          <h2 className="font-semibold">Coming up</h2>
          <ul className="mt-3 grid grid-cols-7 gap-2 text-center text-xs text-muted">
            {ahead.map((n, i) => (
              <li key={i}>
                <span className="flex h-20 items-end">
                  <span className="w-full rounded bg-accent" style={{ height: `${(n / Math.max(...ahead)) * 100}%`, minHeight: n ? 4 : 0 }} />
                </span>
                <span className="mt-1 block font-medium text-ink">{n}</span>
                {i === 0 ? 'Today' : new Date(now + i * 86_400_000).toLocaleDateString(undefined, { weekday: 'short' })}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Study({ deckId, data, setData, done }: { deckId: string | null; data: Data; setData: SetData; done: () => void }) {
  // The queue is fixed when the session starts; cards answered "again" come back at the end.
  const [order, setOrder] = useState<string[]>(() => session(data, deckId).map((c) => c.id));
  const [shown, setShown] = useState(false);
  const [count, setCount] = useState(0);
  const [editing, setEditing] = useState(false);
  const [last, setLast] = useState<{ card: Card; order: string[]; log: Data['log']; newToday: Data['newToday'] } | null>(null);
  const card = data.cards.find((c) => c.id === order[0]);
  const deck = data.decks.find((d) => d.id === (card?.deckId ?? deckId));
  const answer = (g: Grade) => {
    if (!card) return;
    const now = Date.now();
    const next = answerCard(data, card.id, g, now).cards.find((c) => c.id === card.id)!;
    setLast({ card, order, log: data.log, newToday: data.newToday });
    setData((d) => answerCard(d, card.id, g, now));
    // still learning (due within the hour): see it again this session
    setOrder((o) => (next.due - now < 3_600_000 ? [...o.slice(1), card.id] : o.slice(1)));
    setShown(false);
    setCount((n) => n + 1);
  };
  const undo = () => {
    if (!last) return;
    setData((d) => ({ ...d, cards: d.cards.map((c) => (c.id === last.card.id ? last.card : c)), log: last.log, newToday: last.newToday }));
    setOrder(last.order);
    setCount((n) => n - 1);
    setShown(true);
    setLast(null);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'z' || e.key === 'u') return undo();
      if (!shown && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setShown(true);
      } else if (shown) {
        const g = ({ '1': 'again', '2': 'hard', '3': 'good', '4': 'easy', ' ': 'good', Enter: 'good' } as const)[e.key as '1'];
        if (g) {
          e.preventDefault();
          answer(g);
        }
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  if (!card)
    return (
      <div className="rounded-2xl border border-line bg-card p-8 text-center">
        <h2 className="text-xl font-semibold">Done for now</h2>
        <p className="mt-2 text-muted">{count ? `${count} answer${count === 1 ? '' : 's'}${deckId && deck ? ` in ${deck.name}` : ''}. Come back tomorrow for the next ones.` : 'Nothing is due.'}</p>
        <div className="mt-5 flex justify-center gap-2">
          <button onClick={done} className={primary}>
            Back to decks
          </button>
          {last && (
            <button onClick={undo} className={ghost}>
              Undo last answer
            </button>
          )}
        </div>
      </div>
    );
  const grades: { g: Grade; label: string; key: string }[] = [
    { g: 'again', label: 'Again', key: '1' },
    { g: 'hard', label: 'Hard', key: '2' },
    { g: 'good', label: 'Good', key: '3' },
    { g: 'easy', label: 'Easy', key: '4' },
  ];
  return (
    <div className="space-y-4">
      <div className="flex min-h-11 items-center justify-between gap-3 text-sm text-muted">
        <p>
          {deck?.name} · {order.length} left{isNew(card) && ' · new card'}
        </p>
        <span className="flex shrink-0">
          {last && (
            <button onClick={undo} className="h-11 px-2 hover:text-ink">
              Undo
            </button>
          )}
          <button onClick={() => setEditing(true)} className="h-11 px-2 hover:text-ink">
            Edit
          </button>
        </span>
      </div>
      {editing && (
        <CardForm
          key={card.id}
          card={card}
          onSave={(p) => {
            setData((d) => ({ ...d, cards: d.cards.map((x) => (x.id === card.id ? { ...x, ...p } : x)) }));
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      )}
      <div className="flex min-h-72 flex-col justify-center rounded-2xl border border-line bg-card p-6 text-center sm:p-10">
        <Text className="text-xl sm:text-2xl">{card.front}</Text>
        {shown && (
          <>
            {isTrouble(card) && <p className="mt-4 text-sm text-late">You often miss this one. Try rewording it, or splitting it into two cards.</p>}
            <hr className="my-6 border-line" />
            <Text className="text-lg text-accent sm:text-xl">{card.back}</Text>
          </>
        )}
      </div>
      {!shown ? (
        <button onClick={() => setShown(true)} className={`${primary} w-full`}>
          Show answer <span className="hidden font-normal opacity-70 sm:inline">(space)</span>
        </button>
      ) : (
        <div className="grid grid-cols-4 gap-2">
          {grades.map(({ g, label, key }) => (
            <button key={g} onClick={() => answer(g)} className={`${btn} flex h-auto flex-col items-center py-2 ${g === 'again' ? 'border border-late/40 text-late' : g === 'good' ? 'bg-accent text-paper' : 'border border-line'}`}>
              <span className="font-semibold">{label}</span>
              <span className="text-xs opacity-75">
                {preview(card, g, undefined, testStart(deck))}
                <span className="hidden sm:inline"> · {key}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface Question {
  card: Card;
  kind: 'choice' | 'typed';
  options: string[];
}

function Test({ deck, data, setData, done }: { deck: Deck; data: Data; setData: SetData; done: () => void }) {
  const cards = data.cards.filter((c) => c.deckId === deck.id);
  const [setup, setSetup] = useState<{ n: number; mode: 'choice' | 'typed' | 'mixed' } | null>(null);
  const [qs, setQs] = useState<Question[]>([]);
  const [i, setI] = useState(0);
  const [results, setResults] = useState<{ q: Question; given: string; ok: boolean }[]>([]);
  const [typed, setTyped] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; close?: boolean; given: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const missed = (id: string, wrong: boolean) =>
    // a wrong answer is due again now; new cards are still on their way anyway
    setData((d) => ({ ...d, cards: d.cards.map((c) => (c.id === id && !isNew(c) ? { ...c, due: wrong ? Math.min(c.due, Date.now()) : dues.current.get(id) ?? c.due } : c)) }));
  const dues = useRef(new Map<string, number>());
  const start = (n: number, mode: 'choice' | 'typed' | 'mixed') => {
    const backs = cards.map((c) => c.back);
    // the weakest cards first, then random
    const picked = shuffle(cards)
      .sort((a, b) => a.seen - a.right - (b.seen - b.right))
      .reverse()
      .slice(0, n);
    setQs(
      shuffle(picked).map((card, k) => {
        const kind = mode === 'mixed' ? (k % 2 ? 'typed' : 'choice') : mode;
        return { card, kind: kind === 'choice' && backs.length < 2 ? 'typed' : kind, options: choices(card.back, backs) };
      }),
    );
    setI(0);
    setResults([]);
    setTyped('');
    setFeedback(null);
    setSetup({ n, mode });
  };
  const q = qs[i];
  const submit = (given: string) => {
    if (!q || feedback) return;
    const verdict = q.kind === 'choice' ? (given === q.card.back ? 'right' : 'wrong') : checkAnswer(given, q.card.back);
    const ok = verdict !== 'wrong';
    setFeedback({ ok, close: verdict === 'close', given });
    setResults((r) => [...r, { q, given, ok }]);
    dues.current.set(q.card.id, q.card.due);
    if (!ok) missed(q.card.id, true);
  };
  /** Marked by a machine, so you have the last word. */
  const overrule = () => {
    if (!q || !feedback) return;
    const ok = !feedback.ok;
    setFeedback({ ...feedback, ok, close: false });
    setResults((r) => [...r.slice(0, -1), { q, given: feedback.given, ok }]);
    missed(q.card.id, !ok);
  };
  const next = () => {
    setFeedback(null);
    setTyped('');
    setI((x) => x + 1);
    setTimeout(() => input.current?.focus(), 0);
  };

  if (!setup) {
    return (
      <div className="space-y-5 rounded-2xl border border-line bg-card p-6">
        <h2 className="text-xl font-semibold">Practice test: {deck.name}</h2>
        <p className="text-muted">Answers don't change your study schedule, but anything you get wrong comes up again next time you study.</p>
        {(['choice', 'typed', 'mixed'] as const).map((mode) => (
          <div key={mode}>
            <h3 className="mb-2 font-medium">{mode === 'choice' ? 'Multiple choice' : mode === 'typed' ? 'Type the answer' : 'Mixed'}</h3>
            <div className="flex flex-wrap gap-2">
              {[10, 20, cards.length]
                .filter((n, k, a) => n <= cards.length && a.indexOf(n) === k)
                .map((n) => (
                  <button key={n} onClick={() => start(n, mode)} className={ghost}>
                    {n === cards.length ? `All ${n}` : `${n} questions`}
                  </button>
                ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!q) {
    const right = results.filter((r) => r.ok).length;
    const wrong = results.filter((r) => !r.ok);
    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-line bg-card p-6 text-center">
          <p className="text-5xl font-bold">{Math.round((right / results.length) * 100)}%</p>
          <p className="mt-2 text-muted">
            {right} of {results.length} right
          </p>
        </div>
        {wrong.length > 0 && (
          <section className="rounded-2xl border border-line bg-card p-5">
            <h3 className="font-semibold">To go over</h3>
            <ul className="mt-3 divide-y divide-line">
              {wrong.map(({ q: w, given }) => (
                <li key={w.card.id} className="py-3">
                  <Text className="font-medium">{w.card.front}</Text>
                  <Text className="text-sm text-accent">{w.card.back}</Text>
                  {given && <p className="text-sm text-late line-through">{given}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="flex gap-2">
          <button
            onClick={done}
            className={primary}
          >
            Finish
          </button>
          <button onClick={() => start(setup.n, setup.mode)} className={ghost}>
            Another test
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm text-muted">
        <span>
          Question {i + 1} of {qs.length}
        </span>
        <span>{results.filter((r) => r.ok).length} right so far</span>
      </div>
      <div className="h-1.5 rounded-full bg-accent-soft">
        <div className="h-1.5 rounded-full bg-accent transition-all" style={{ width: `${(i / qs.length) * 100}%` }} />
      </div>
      <div className="rounded-2xl border border-line bg-card p-6 sm:p-8">
        <Text className="text-xl">{q.card.front}</Text>
      </div>
      {q.kind === 'choice' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {q.options.map((o) => {
            const state = !feedback ? '' : o === q.card.back ? 'border-accent bg-accent-soft' : o === feedback.given ? 'border-late bg-late-soft' : 'opacity-50';
            return (
              <button key={o} disabled={!!feedback} onClick={() => submit(o)} className={`min-h-12 rounded-lg border border-line bg-card px-4 py-3 text-left whitespace-pre-line ${state}`}>
                <Text>{o}</Text>
              </button>
            );
          })}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (feedback) next();
            else submit(typed);
          }}
          className="flex gap-2"
        >
          <input ref={input} autoFocus value={typed} disabled={!!feedback} onChange={(e) => setTyped(e.target.value)} aria-label="Your answer" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="Your answer" className="h-12 min-w-0 flex-1 rounded-lg border border-line bg-card px-3 text-lg" />
          {!feedback && <button className={primary}>Check</button>}
        </form>
      )}
      {feedback && (
        <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl p-4 ${feedback.ok ? 'bg-accent-soft' : 'bg-late-soft'}`}>
          <div role="status" className="min-w-0">
            <span className={`font-semibold ${feedback.ok ? 'text-accent' : 'text-late'}`}>{feedback.ok ? (feedback.close ? 'Right (check the spelling)' : 'Right') : 'Not quite'}</span>
            {(!feedback.ok || feedback.close) && <Text>{`Answer: ${q.card.back}`}</Text>}
          </div>
          <span className="flex gap-2">
            {q.kind === 'typed' && (
              <button onClick={overrule} className={ghost}>
                {feedback.ok ? 'Mark it wrong' : 'I was right'}
              </button>
            )}
            <button autoFocus onClick={next} className={primary}>
              {i + 1 === qs.length ? 'See results' : 'Next'}
            </button>
          </span>
        </div>
      )}
    </div>
  );
}

function DeckEditor({ deck, data, setData, gone, go }: { deck: Deck; data: Data; setData: SetData; gone: () => void; go: (v: View) => void }) {
  const cards = data.cards.filter((c) => c.deckId === deck.id);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [paste, setPaste] = useState('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [only, setOnly] = useState<'all' | 'due' | 'new' | 'trouble'>('all');
  const parsed = useMemo(() => parseCards(paste), [paste]);
  const now = Date.now();
  const fresh = withoutRepeats(parsed.cards, cards);
  const repeats = parsed.cards.length - fresh.length;
  const flipped = withoutRepeats(cards.map((c) => ({ front: c.back, back: c.front })), cards);
  const add = (pairs: { front: string; back: string }[]) => setData((d) => ({ ...d, cards: [...d.cards, ...pairs.map((p) => newCard(deck.id, p.front, p.back))] }));
  const shown = cards.filter((c) => (only === 'all' || (only === 'new' ? isNew(c) : only === 'due' ? !isNew(c) && c.due <= now : isTrouble(c))) && `${c.front} ${c.back}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-6">
      <input
        value={deck.name}
        onChange={(e) => setData((d) => ({ ...d, decks: d.decks.map((x) => (x.id === deck.id ? { ...x, name: e.target.value } : x)) }))}
        aria-label="Deck name"
        className="w-full rounded-lg bg-transparent py-1 text-2xl font-semibold outline-none focus:bg-card"
      />
      <label className="flex flex-wrap items-center gap-3 text-sm font-medium">
        Test on
        <input
          type="date"
          value={deck.test ?? ''}
          min={dayKey()}
          onChange={(e) => {
            const v = e.target.value;
            setData((d) => ({ ...d, decks: d.decks.map((x) => (x.id === deck.id ? { ...x, test: isDay(v) ? v : undefined } : x)) }));
          }}
          className="h-11 rounded-lg border border-line bg-card px-3"
        />
        <span className="font-normal text-muted">{daysToTest(deck, now) === null ? "Optional: you'll see every card before it" : `${testText(daysToTest(deck, now))}: ${newLeft(data, deck.id, now)} new cards left today to be ready`}</span>
      </label>
      {cards.length > 0 && (
        <div className="flex gap-2">
          <button onClick={() => go({ name: 'study', deckId: deck.id })} className={primary}>
            Study now
          </button>
          <button disabled={cards.length < 2} onClick={() => go({ name: 'test', deckId: deck.id })} className={`${ghost} disabled:opacity-40`}>
            Practice test
          </button>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!front.trim() || !back.trim()) return;
            add([{ front: front.trim(), back: back.trim() }]);
            setFront('');
            setBack('');
            (e.currentTarget.elements[0] as HTMLElement).focus();
          }}
          className="space-y-3 rounded-xl border border-line bg-card p-4"
        >
          <h3 className="font-semibold">Add a card</h3>
          <textarea aria-label="Question" value={front} onChange={(e) => setFront(e.target.value)} rows={2} placeholder="Question" className="w-full rounded-lg border border-line bg-paper p-3" />
          <textarea aria-label="Answer" value={back} onChange={(e) => setBack(e.target.value)} rows={2} placeholder="Answer (for typed tests, separate other right answers with /)" className="w-full rounded-lg border border-line bg-paper p-3" />
          <button className={primary}>Add</button>
        </form>
        <div className="space-y-3 rounded-xl border border-line bg-card p-4">
          <h3 className="font-semibold">Paste notes</h3>
          <textarea
            aria-label="Notes"
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            rows={5}
            placeholder={'question :: answer\nQ: question  then  A: answer\n## heading  then the answer below\nThe {{missing word}} in a sentence\nor two columns copied from a spreadsheet'}
            className="w-full rounded-lg border border-line bg-paper p-3 font-mono text-sm"
          />
          <div className="flex items-center gap-3">
            <button
              disabled={!fresh.length}
              onClick={() => {
                add(fresh);
                setPaste('');
              }}
              className={`${primary} disabled:opacity-40`}
            >
              Add {fresh.length || ''} card{fresh.length === 1 ? '' : 's'}
            </button>
            {paste && <span className="text-sm text-muted">{[parsed.skipped ? `${parsed.skipped} line${parsed.skipped === 1 ? '' : 's'} didn't look like a card` : '', repeats ? `${repeats} already here` : ''].filter(Boolean).join(' · ') || 'All lines understood'}</span>}
          </div>
        </div>
      </div>
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{cards.length} cards</h3>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Show" value={only} onChange={(e) => setOnly(e.target.value as typeof only)} className="h-11 rounded-lg border border-line bg-card px-2">
              <option value="all">All cards</option>
              <option value="due">Due</option>
              <option value="new">New</option>
              <option value="trouble">Often missed</option>
            </select>
            <input type="search" aria-label="Search cards" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search cards" className="h-11 rounded-lg border border-line bg-card px-3" />
          </div>
        </div>
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
          {shown.map((c) =>
            editing === c.id ? (
              <li key={c.id} className="p-3">
                <CardForm
                  card={c}
                  onSave={(p) => {
                    setData((d) => ({ ...d, cards: d.cards.map((x) => (x.id === c.id ? { ...x, ...p } : x)) }));
                    setEditing(null);
                  }}
                  onCancel={() => setEditing(null)}
                  onDelete={() => confirm('Delete this card?') && setData((d) => ({ ...d, cards: d.cards.filter((x) => x.id !== c.id) }))}
                />
              </li>
            ) : (
              <li key={c.id}>
                <button onClick={() => setEditing(c.id)} className="grid w-full gap-1 px-4 py-3 text-left sm:grid-cols-[1fr_1fr_auto] sm:gap-4">
                  <Text>{c.front}</Text>
                  <Text className="text-muted">{c.back}</Text>
                  <span className="text-xs whitespace-nowrap text-muted">{isNew(c) ? 'New' : c.due <= now ? 'Due' : `In ${Math.max(1, Math.round((c.due - now) / 86_400_000))}d`}</span>
                </button>
              </li>
            ),
          )}
        </ul>
        {cards.length > 0 && shown.length === 0 && <p className="mt-2 text-muted">No cards match.</p>}
        {cards.length === 0 && <p className="mt-2 text-muted">No cards yet. Add one above or paste your notes.</p>}
      </section>
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        <button onClick={() => download(`${deck.name}.txt`, exportCards(cards), 'text/plain')} className={ghost}>
          Export as text
        </button>
        {flipped.length > 0 && (
          <button onClick={() => confirm(`Add ${flipped.length} cards that ask for the question from the answer?`) && add(flipped)} className={ghost}>
            Learn both ways
          </button>
        )}
        <button
          onClick={() => {
            if (!confirm(`Reset progress for all ${cards.length} cards? They'll all be new again.`)) return;
            setData((d) => ({ ...d, cards: d.cards.map((c) => (c.deckId === deck.id ? { ...newCard(deck.id, c.front, c.back, c.created), id: c.id } : c)) }));
          }}
          className={ghost}
        >
          Reset progress
        </button>
        <button
          onClick={() => {
            if (!confirm(`Delete ${deck.name} and its ${cards.length} cards?`)) return;
            setData((d) => ({ ...d, decks: d.decks.filter((x) => x.id !== deck.id), cards: d.cards.filter((c) => c.deckId !== deck.id) }));
            gone();
          }}
          className={`${btn} text-late hover:bg-late-soft`}
        >
          Delete deck
        </button>
      </div>
    </div>
  );
}

function CardForm({ card, onSave, onCancel, onDelete }: { card: Card; onSave: (p: Pair) => void; onCancel: () => void; onDelete?: () => void }) {
  const [front, setFront] = useState(card.front);
  const [back, setBack] = useState(card.back);
  const area = 'w-full rounded-lg border border-line bg-paper p-2';
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (front.trim() && back.trim()) onSave({ front: front.trim(), back: back.trim() });
      }}
      className="space-y-2"
    >
      <textarea aria-label="Question" value={front} onChange={(e) => setFront(e.target.value)} rows={2} className={area} />
      <textarea aria-label="Answer" value={back} onChange={(e) => setBack(e.target.value)} rows={2} className={area} />
      <div className="flex gap-2">
        <button disabled={!front.trim() || !back.trim()} className={`${primary} disabled:opacity-40`}>
          Save
        </button>
        <button type="button" onClick={onCancel} className={ghost}>
          Cancel
        </button>
        {onDelete && (
          <button type="button" onClick={onDelete} className={`${btn} ml-auto text-late`}>
            Delete
          </button>
        )}
      </div>
    </form>
  );
}

function Settings({ data, setData }: { data: Data; setData: SetData }) {
  const [msg, setMsg] = useState('');
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="space-y-3 rounded-xl border border-line bg-card p-5">
        <h2 className="font-semibold">Studying</h2>
        <label className="block text-sm font-medium">
          New cards per deck each day
          <select
            value={data.settings.newPerDay}
            onChange={(e) => setData((d) => ({ ...d, settings: { ...d.settings, newPerDay: Number(e.target.value) } }))}
            className="mt-1 h-11 w-full rounded-lg border border-line bg-paper px-3"
          >
            {[5, 10, 20, 30, 50, 100, 9999].map((n) => (
              <option key={n} value={n}>
                {n === 9999 ? 'No limit (cramming)' : n}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-muted">Keys while studying: space shows the answer, then 1 Again, 2 Hard, 3 Good, 4 Easy. U undoes the last answer.</p>
      </section>
      <section className="space-y-3 rounded-xl border border-line bg-card p-5">
        <h2 className="font-semibold">Your data</h2>
        <p className="text-sm text-muted">Decks are saved only in this browser. Back up to move them to another device.</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => download(`recall-backup-${dayKey()}.json`, JSON.stringify(data), 'application/json')} className={ghost}>
            Back up
          </button>
          <label className={`${ghost} flex cursor-pointer items-center`}>
            Restore…
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const d = validate(JSON.parse(await f.text()));
                  if (confirm(`Replace everything with ${d.decks.length} decks and ${d.cards.length} cards from this backup?`)) {
                    setData(d);
                    setMsg('Restored.');
                  }
                } catch (err) {
                  setMsg(err instanceof SyntaxError ? "That file isn't a Recall backup." : (err as Error).message);
                }
              }}
            />
          </label>
        </div>
        {msg && <p role="status">{msg}</p>}
      </section>
    </div>
  );
}
