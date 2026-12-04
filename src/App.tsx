import { useEffect, useMemo, useRef, useState } from 'react';
import { isNew, mastery, newCard, preview, queue, review, type Card, type Grade } from './lib/srs';
import { dayKey, download, SAMPLE, streak, useData, validate, type Data, type Deck } from './lib/store';
import { checkAnswer, choices, parseCards, shuffle } from './lib/text';

type View = { name: 'home' } | { name: 'study'; deckId: string } | { name: 'test'; deckId: string } | { name: 'deck'; deckId: string } | { name: 'settings' };
type SetData = ReturnType<typeof useData>[1];

const btn = 'h-11 rounded-lg px-4 font-medium';
const primary = `${btn} bg-accent text-paper font-semibold`;
const ghost = `${btn} border border-line hover:border-accent`;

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
          <button onClick={() => setView({ name: 'settings' })} className="text-sm text-muted hover:text-ink">
            Settings
          </button>
        ) : (
          <button onClick={() => setView({ name: 'home' })} className="text-sm text-muted hover:text-ink">
            ← All decks
          </button>
        )}
      </header>
      {view.name === 'home' && <Home data={data} setData={setData} go={setView} />}
      {view.name === 'study' && deck && <Study deck={deck} data={data} setData={setData} done={() => setView({ name: 'home' })} />}
      {view.name === 'test' && deck && <Test deck={deck} data={data} setData={setData} done={() => setView({ name: 'home' })} />}
      {view.name === 'deck' && deck && <DeckEditor deck={deck} data={data} setData={setData} gone={() => setView({ name: 'home' })} go={setView} />}
      {view.name === 'settings' && <Settings data={data} setData={setData} />}
    </div>
  );
}

function newLeft(data: Data, deckId: string) {
  const used = data.newToday.day === dayKey() ? (data.newToday.byDeck[deckId] ?? 0) : 0;
  return Math.max(0, data.settings.newPerDay - used);
}

function Home({ data, setData, go }: { data: Data; setData: SetData; go: (v: View) => void }) {
  const now = Date.now();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const today = data.log[dayKey()] ?? 0;
  const days = streak(data.log);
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
      <ul className="grid gap-3 sm:grid-cols-2">
        {data.decks.map((d) => {
          const cards = data.cards.filter((c) => c.deckId === d.id);
          const due = cards.filter((c) => !isNew(c) && c.due <= now).length;
          const fresh = Math.min(cards.filter(isNew).length, newLeft(data, d.id));
          const m = mastery(cards);
          return (
            <li key={d.id} className="flex flex-col rounded-xl border border-line bg-card p-4">
              <button onClick={() => go({ name: 'deck', deckId: d.id })} className="text-left">
                <h3 className="font-semibold">{d.name}</h3>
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
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Deck name, e.g. Biology 101 test 2" maxLength={80} className="h-11 flex-1 rounded-lg border border-line bg-card px-3" />
          <button className={primary}>Create</button>
        </form>
      ) : (
        <button onClick={() => setNaming(true)} className={ghost}>
          + New deck
        </button>
      )}
    </div>
  );
}

function Study({ deck, data, setData, done }: { deck: Deck; data: Data; setData: SetData; done: () => void }) {
  // The queue is fixed when the session starts; cards answered "again" come back at the end.
  const [order, setOrder] = useState<string[]>(() => queue(data.cards.filter((c) => c.deckId === deck.id), Date.now(), newLeft(data, deck.id)).map((c) => c.id));
  const [shown, setShown] = useState(false);
  const [count, setCount] = useState(0);
  const card = data.cards.find((c) => c.id === order[0]);
  const answer = (g: Grade) => {
    if (!card) return;
    const now = Date.now();
    const next = review(card, g, now);
    const today = dayKey(now);
    setData((d) => ({
      ...d,
      cards: d.cards.map((c) => (c.id === card.id ? next : c)),
      log: { ...d.log, [today]: (d.log[today] ?? 0) + 1 },
      newToday: isNew(card)
        ? { day: today, byDeck: { ...(d.newToday.day === today ? d.newToday.byDeck : {}), [deck.id]: ((d.newToday.day === today ? d.newToday.byDeck[deck.id] : 0) ?? 0) + 1 } }
        : d.newToday,
    }));
    // still learning (due within the hour): see it again this session
    setOrder((o) => (next.due - now < 3_600_000 ? [...o.slice(1), card.id] : o.slice(1)));
    setShown(false);
    setCount((n) => n + 1);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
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
        <p className="mt-2 text-muted">{count ? `${count} answers in ${deck.name}. Come back tomorrow for the next ones.` : 'Nothing is due in this deck.'}</p>
        <button onClick={done} className={`${primary} mt-5`}>
          Back to decks
        </button>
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
      <p className="text-sm text-muted">
        {deck.name} · {order.length} left{isNew(card) && ' · new card'}
      </p>
      <div className="flex min-h-72 flex-col justify-center rounded-2xl border border-line bg-card p-6 text-center sm:p-10">
        <p className="text-xl whitespace-pre-line sm:text-2xl">{card.front}</p>
        {shown && (
          <>
            <hr className="my-6 border-line" />
            <p className="text-lg whitespace-pre-line text-accent sm:text-xl">{card.back}</p>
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
                {preview(card, g)}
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
    setSetup({ n, mode });
  };
  const q = qs[i];
  const submit = (given: string) => {
    if (!q || feedback) return;
    const verdict = q.kind === 'choice' ? (given === q.card.back ? 'right' : 'wrong') : checkAnswer(given, q.card.back);
    const ok = verdict !== 'wrong';
    setFeedback({ ok, close: verdict === 'close', given });
    setResults((r) => [...r, { q, given, ok }]);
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
                  <p className="font-medium whitespace-pre-line">{w.card.front}</p>
                  <p className="text-sm text-accent">{w.card.back}</p>
                  {given && <p className="text-sm text-late line-through">{given}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="flex gap-2">
          <button
            onClick={() => {
              const ids = new Set(wrong.map((w) => w.q.card.id));
              // wrong answers are due again now (learnt cards keep their place in learning)
              setData((d) => ({ ...d, cards: d.cards.map((c) => (ids.has(c.id) && !isNew(c) ? { ...c, due: Date.now() } : c)) }));
              done();
            }}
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
        <p className="text-xl whitespace-pre-line">{q.card.front}</p>
      </div>
      {q.kind === 'choice' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {q.options.map((o) => {
            const state = !feedback ? '' : o === q.card.back ? 'border-accent bg-accent-soft' : o === feedback.given ? 'border-late bg-late-soft' : 'opacity-50';
            return (
              <button key={o} disabled={!!feedback} onClick={() => submit(o)} className={`min-h-12 rounded-lg border border-line bg-card px-4 py-3 text-left whitespace-pre-line ${state}`}>
                {o}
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
          <input ref={input} autoFocus value={typed} disabled={!!feedback} onChange={(e) => setTyped(e.target.value)} placeholder="Your answer" className="h-12 flex-1 rounded-lg border border-line bg-card px-3 text-lg" />
          {!feedback && <button className={primary}>Check</button>}
        </form>
      )}
      {feedback && (
        <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl p-4 ${feedback.ok ? 'bg-accent-soft' : 'bg-late-soft'}`}>
          <p>
            <span className={`font-semibold ${feedback.ok ? 'text-accent' : 'text-late'}`}>{feedback.ok ? (feedback.close ? 'Right (check the spelling)' : 'Right') : 'Not quite'}</span>
            {(!feedback.ok || feedback.close) && <span className="block whitespace-pre-line">Answer: {q.card.back}</span>}
          </p>
          <button autoFocus onClick={next} className={primary}>
            {i + 1 === qs.length ? 'See results' : 'Next'}
          </button>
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
  const parsed = useMemo(() => parseCards(paste), [paste]);
  const now = Date.now();
  const add = (pairs: { front: string; back: string }[]) => setData((d) => ({ ...d, cards: [...d.cards, ...pairs.map((p) => newCard(deck.id, p.front, p.back))] }));
  const shown = cards.filter((c) => `${c.front} ${c.back}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-6">
      <input
        value={deck.name}
        onChange={(e) => setData((d) => ({ ...d, decks: d.decks.map((x) => (x.id === deck.id ? { ...x, name: e.target.value } : x)) }))}
        aria-label="Deck name"
        className="w-full rounded-lg bg-transparent py-1 text-2xl font-semibold outline-none focus:bg-card"
      />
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
          <textarea value={front} onChange={(e) => setFront(e.target.value)} rows={2} placeholder="Question" className="w-full rounded-lg border border-line bg-paper p-3" />
          <textarea value={back} onChange={(e) => setBack(e.target.value)} rows={2} placeholder="Answer (for typed tests, separate other right answers with /)" className="w-full rounded-lg border border-line bg-paper p-3" />
          <button className={primary}>Add</button>
        </form>
        <div className="space-y-3 rounded-xl border border-line bg-card p-4">
          <h3 className="font-semibold">Paste notes</h3>
          <textarea
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            rows={5}
            placeholder={'question :: answer\nQ: question  then  A: answer\n## heading  then the answer below\nor two columns copied from a spreadsheet'}
            className="w-full rounded-lg border border-line bg-paper p-3 font-mono text-sm"
          />
          <div className="flex items-center gap-3">
            <button
              disabled={!parsed.cards.length}
              onClick={() => {
                add(parsed.cards);
                setPaste('');
              }}
              className={`${primary} disabled:opacity-40`}
            >
              Add {parsed.cards.length || ''} cards
            </button>
            {paste && <span className="text-sm text-muted">{parsed.skipped ? `${parsed.skipped} lines didn't look like a card` : 'All lines understood'}</span>}
          </div>
        </div>
      </div>
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{cards.length} cards</h3>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search cards" className="h-10 rounded-lg border border-line bg-card px-3" />
        </div>
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
          {shown.map((c) =>
            editing === c.id ? (
              <li key={c.id} className="space-y-2 p-3">
                <textarea defaultValue={c.front} id={`f-${c.id}`} rows={2} className="w-full rounded-lg border border-line bg-paper p-2" />
                <textarea defaultValue={c.back} id={`b-${c.id}`} rows={2} className="w-full rounded-lg border border-line bg-paper p-2" />
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      const f = (document.getElementById(`f-${c.id}`) as HTMLTextAreaElement).value.trim();
                      const b = (document.getElementById(`b-${c.id}`) as HTMLTextAreaElement).value.trim();
                      if (f && b) setData((d) => ({ ...d, cards: d.cards.map((x) => (x.id === c.id ? { ...x, front: f, back: b } : x)) }));
                      setEditing(null);
                    }}
                    className={primary}
                  >
                    Save
                  </button>
                  <button onClick={() => setEditing(null)} className={ghost}>
                    Cancel
                  </button>
                  <button onClick={() => setData((d) => ({ ...d, cards: d.cards.filter((x) => x.id !== c.id) }))} className={`${btn} ml-auto text-late`}>
                    Delete
                  </button>
                </div>
              </li>
            ) : (
              <li key={c.id}>
                <button onClick={() => setEditing(c.id)} className="grid w-full gap-1 px-4 py-3 text-left sm:grid-cols-[1fr_1fr_auto] sm:gap-4">
                  <span className="whitespace-pre-line">{c.front}</span>
                  <span className="whitespace-pre-line text-muted">{c.back}</span>
                  <span className="text-xs text-muted">{isNew(c) ? 'New' : c.due <= now ? 'Due' : `In ${Math.max(1, Math.round((c.due - now) / 86_400_000))}d`}</span>
                </button>
              </li>
            ),
          )}
        </ul>
        {cards.length === 0 && <p className="mt-2 text-muted">No cards yet. Add one above or paste your notes.</p>}
      </section>
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        <button onClick={() => download(`${deck.name}.txt`, cards.map((c) => `${c.front.replace(/\n/g, ' ')} :: ${c.back.replace(/\n/g, ' ')}`).join('\n'), 'text/plain')} className={ghost}>
          Export as text
        </button>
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
        <p className="text-sm text-muted">Keys while studying: space shows the answer, then 1 Again, 2 Hard, 3 Good, 4 Easy.</p>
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
