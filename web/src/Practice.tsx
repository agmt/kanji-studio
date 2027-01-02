import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CircleCheck, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { DetailBatchContext, KanjiPage } from './KanjiEntry';
import { Gloss } from './Gloss';
import { StudyList } from './StudyList';
import { Writing } from './WritingPad';
import {
  cleanKana,
  getJson,
  go,
  listName,
  modeNames,
  knowledgeByPrompt,
  resolveMeanings,
  prettyKana,
  readings,
  studyBatches,
  type Kanji,
  type Language,
  type Meanings,
  type Mode,
  type Settings,
  type Review,
  type Word,
} from './model';

type Card = { frequency?: number; text: string; meanings: Meanings; readings: string[]; alternateMeanings?: string[] };
// Some translations append Japanese examples that spell out the answer.
function practiceMeanings(k: Kanji, language: Language) {
  const { meanings } = k;
  const { language: lang, values } = resolveMeanings(meanings, language);
  if (!values.some((value) => value.includes(k.char))) return meanings;
  const clues = values.map((value) => {
    if (!value.includes(k.char)) return value;
    return value.split(/\p{Script=Han}/u, 1)[0].replace(/^\d+[.)]\s*/, '').trim();
  }).filter(Boolean);
  return { ...meanings, [lang]: clues };
}

const texts = (cards: Card[]) => cards.map((c) => c.text);

function shuffle<T>(items: T[]) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function ReviewEntry({ text, kanji, lang, reviews }: { text: string; kanji: Kanji[]; lang: Language; reviews: Review[] }) {
  const chars = [...new Set(text)];
  const [char, setChar] = useState(chars[0]);
  const k = kanji.find((k) => k.char === char)!;
  return (
    <>
      {chars.length > 1 && (
        <div className="part-list review-characters" role="group" aria-label="Kanji in this word">
          {chars.map((c) => (
            <button key={c} aria-pressed={c === char} onClick={() => setChar(c)} lang="ja">
              {c}
            </button>
          ))}
        </div>
      )}
      <KanjiPage key={char} k={k} lang={lang} reviews={reviews} inline />
    </>
  );
}
export function ReadingTypeControl({ settings, change }: {
  settings: Settings;
  change: (s: Settings) => void;
}) {
  return (
    <label>
      Reading type
      <select
        value={settings.readingType}
        onChange={(e) => change({ ...settings, readingType: e.target.value as Settings['readingType'] })}
      >
        <option value="kun">Kun’yomi (native Japanese)</option>
        <option value="on">On’yomi (from Chinese)</option>
      </select>
    </label>
  );
}

export function Practice({
  mode,
  kanji,
  settings,
  change,
  reviews,
  record,
}: {
  mode: Mode;
  kanji: Kanji[];
  settings: Settings;
  change: (s: Settings) => void;
  reviews: Review[];
  record: (r: Review) => void;
}) {
  const compound = mode === 'recognition' && settings.recognition === 'words';
  const [words, setWords] = useState<Word[]>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!compound || words) return;
    let live = true;
    setError(false);
    getJson<Word[]>('words.json').then(
      (w) => {
        if (live) setWords(w);
      },
      () => {
        if (live) setError(true);
      }
    );
    return () => {
      live = false;
    };
  }, [compound, retry, words]);
  // A new script or meaning language redraws the page and keeps the session.
  const { kanjiStyle, language, readingType: preferredType, ...practiceSettings } = settings;
  const readingType = mode === 'reading' ? preferredType : undefined;
  const pool: Card[] = useMemo(() => {
    if (compound) {
      const bySpelling = new Map<string, Word[]>();
      for (const word of words || []) {
        const entries = bySpelling.get(word.text);
        if (entries) entries.push(word);
        else bySpelling.set(word.text, [word]);
      }
      return Array.from(bySpelling.values(), (entries) => {
        const word = entries.find((w) => w.meanings[language]?.length) ?? entries[0];
        const { text, frequency, kana, meanings } = word;
        const answerLanguage = resolveMeanings(meanings, language).language;
        // The prompt gives no reading to distinguish entries with the same spelling.
        const alternateMeanings = entries.length > 1
          ? entries.filter((w) => w !== word).flatMap((w) => w.meanings[answerLanguage] ?? [])
          : undefined;
        return { text, frequency, readings: [kana], meanings, alternateMeanings };
      });
    }
    const entries = readingType ? kanji.filter((k) => k[readingType].length) : kanji;
    return entries.map((k) => ({
      text: k.char, frequency: k.frequency, meanings: practiceMeanings(k, language),
      readings: readingType ? k[readingType] : readings(k),
    }));
  }, [compound, kanji, language, readingType, words]);
  return (
    <>
      <header className="page-heading">
        <div>
          <div className="eyebrow">Practice session</div>
          <h1>{modeNames[mode]}</h1>
        </div>
        <a className="secondary" href="#/settings">
          <SlidersHorizontal size={16} /> Settings
        </a>
      </header>
      <div className="mode-tabs" role="group" aria-label="Practice modes">
        {(Object.keys(modeNames) as Mode[]).map((m) => (
          <a key={m} href={'#/practice/' + m} aria-current={mode === m ? 'page' : undefined}>
            {modeNames[m]}
          </a>
        ))}
      </div>
      <StudyList settings={settings} kanji={kanji} change={change}>
        {mode === 'reading' && <ReadingTypeControl settings={settings} change={change} />}
      </StudyList>
      {compound && !words ? (
        error
          ? <button onClick={() => setRetry((n) => n + 1)}>Retry loading words</button>
          : <p>Loading compound words…</p>
      ) : (
        <Session key={mode + JSON.stringify([practiceSettings, readingType])} mode={mode} pool={pool}
          kanji={kanji} settings={settings} reviews={reviews} record={record} />
      )}
    </>
  );
}

function Session({
  mode,
  pool,
  kanji,
  settings,
  reviews,
  record,
}: {
  mode: Mode;
  pool: Card[];
  kanji: Kanji[];
  settings: Settings;
  reviews: Review[];
  record: (r: Review) => void;
}) {
  const { list, grade, jlpt, customLists, customList } = settings;
  const customKanji = customLists.find((l) => l.name === customList)?.kanji;
  const candidates = useMemo(() => {
    if (list === 'all' || list === 'repetition') return pool;
    const members = new Set(customKanji);
    const entries = new Map(kanji.map((k) => [k.char, k]));
    return pool.filter(({ text }) => {
      const chars = [...text];
      if (list === 'custom') return chars.every((c) => members.has(c));
      if (list === 'jlpt') {
        // A compound takes the level of its hardest constituent. N1 is hardest.
        return Math.min(...chars.map((c) => entries.get(c)?.jlpt ?? 0)) === jlpt;
      }
      if (!grade) return true;
      if (chars.length === 1) return entries.get(text)?.grade === grade;
      return chars.every((c) => entries.get(c)!.grade <= grade);
    });
  }, [pool, kanji, list, grade, jlpt, customKanji]);
  function newDeck(after?: string) {
    if (settings.list === 'repetition' || settings.list === 'all') {
      const repeat = settings.list === 'repetition';
      const scoreMode = repeat ? mode : 'recognition';
      const scores = knowledgeByPrompt(reviews, scoreMode, settings.language);
      const knowledge = (text: string) => {
        const score = scores.get(text);
        return score ? score.total / score.attempts : 0;
      };
      const eligible = candidates.filter(({ text }) => repeat ? scores.get(text)?.solved : knowledge(text) < 70)
        .sort((a, b) => (repeat ? knowledge(a.text) - knowledge(b.text) : 0)
          || (a.frequency ?? Number.MAX_SAFE_INTEGER) - (b.frequency ?? Number.MAX_SAFE_INTEGER)
          || a.text.localeCompare(b.text, 'ja'));
      // Reading and Writing do not change recognition scores, so resume after the last card.
      if (!repeat && mode !== 'recognition' && after) {
        const start = eligible.findIndex((card) => card.text === after) + 1;
        if (start < eligible.length) return texts(eligible.slice(start, start + 10));
      }
      return texts(eligible.slice(0, 10));
    }
    const last = new Map(
      reviews
        .filter((r) => r.mode === mode && r.language === settings.language)
        .map((r) => [r.text, r])
    );
    // Give missed cards another visit, then unseen cards, then older successful cards.
    const rank = (c: Card) => {
      const r = last.get(c.text);
      return !r ? 1 : r.correct ? 2 : 0;
    };
    return texts(shuffle(candidates)
      .sort(
        (a, b) =>
          rank(a) - rank(b) ||
          (last.get(a.text)?.date || '').localeCompare(last.get(b.text)?.date || '')
      )
      .slice(0, 10));
  }
  const [deck, setDeck] = useState(() => newDeck());
  const batches = useMemo(() => studyBatches(kanji, deck), [kanji, deck]);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);
  const [typed, setTyped] = useState('');
  const locked = useRef(false);
  const cards = useMemo(() => new Map(pool.map((c) => [c.text, c])), [pool]);
  const card = cards.get(deck[index])!;
  // One draw per card keeps the answer choices in place when the language changes.
  const draw = useMemo(() => ({
    candidates: shuffle(texts(candidates)),
    pool: shuffle(texts(pool)),
    places: shuffle([0, 1, 2, 3]),
  }), [deck, index]);
  const meaningLanguage = card && resolveMeanings(card.meanings, settings.language).language;
  const typedReading = mode === 'reading' && settings.reading === 'type';
  const options = useMemo(() => {
    if (!card || mode === 'writing' || typedReading) return [];
    // Every recognition choice uses the answer's language so the fallback cannot reveal it.
    const values = (c: Card) =>
      mode === 'reading' ? c.readings.map(prettyKana) : c.meanings[meaningLanguage] ?? [];
    const key = (s: string) => (mode === 'reading' ? cleanKana(s) : s.toLocaleLowerCase());
    const answers = values(card);
    const used = new Set([...answers, ...card.alternateMeanings ?? []].map(key));
    const choices = [{ text: answers[0], correct: true }];
    function addChoices(drawn: string[]) {
      for (const text of drawn) {
        const label = values(cards.get(text)!)[0];
        if (!label || used.has(key(label)) || text === card.text) continue;
        used.add(key(label));
        choices.push({ text: label, correct: false });
        if (choices.length === 4) break;
      }
    }
    addChoices(draw.candidates);
    if (choices.length < 4 && candidates !== pool) addChoices(draw.pool);
    return draw.places.flatMap((i) => choices[i] ?? []);
  }, [card, cards, draw, mode, candidates, pool, typedReading, meaningLanguage]);
  function answer(correct: boolean, drawingQuality?: number) {
    if (locked.current) return;
    locked.current = true;
    setResult(correct);
    if (correct) setScore((s) => s + 1);
    record({
      id: Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
        n.toString(16).padStart(2, '0')
      ).join(''),
      date: new Date().toISOString(),
      mode,
      text: card.text,
      correct,
      ...(drawingQuality === undefined ? {} : { drawingQuality }),
      language: settings.language,
    });
  }
  function next() {
    locked.current = false;
    setIndex((i) => i + 1);
    setTyped('');
    setResult(null);
  }
  const reading = settings.readingType === 'kun' ? 'a kun’yomi' : 'an on’yomi';
  if (!deck.length) {
    const message = settings.list === 'repetition'
      ? 'Answer a card correctly in this mode and language to add it to Repetition.'
      : settings.list === 'all'
        ? 'All available cards have reached 70% recognition accuracy in this language.'
        : mode === 'reading'
          ? 'Try another reading type or study list.'
          : 'No cards match this list and prompt type.';
    return (
      <p className="panel empty-list">
        {mode === 'reading' && `No cards with ${reading} are available in this list. `}
        {message}
      </p>
    );
  }
  if (!card)
    return (
      <section className="panel finish">
        <CircleCheck size={46} />
        <h1>Session complete</h1>
        <p>
          {score} of {deck.length} correct on the first try.
        </p>
        <button
          className="primary"
          onClick={() => {
            setDeck(newDeck(deck.at(-1)));
            setIndex(0);
            setScore(0);
          }}
        >
          Practice again
        </button>
        <button className="secondary" onClick={() => go('desk')}>
          Back to study desk
        </button>
      </section>
    );
  return (
    <DetailBatchContext.Provider value={batches}>
      <section className="panel exercise">
        <div className="exercise-meta">
          <span>
            {listName(settings)} · {card.text.length > 1 ? 'Compound word' : 'Kanji'}
          </span>
          <span>
            Card {index + 1} / {deck.length}
          </span>
        </div>
        <progress
          value={index + (result !== null ? 1 : 0)}
          max={deck.length}
          aria-label="Session progress"
        />
        <h2>
          {result !== null && mode !== 'writing'
            ? 'Review'
            : mode === 'recognition'
              ? (meaningLanguage === settings.language ? 'What does this mean?' : 'What does this mean in English?')
              : mode === 'reading'
                ? (typedReading ? 'Enter ' : 'Choose ') + reading
                : 'Draw the kanji'}
        </h2>
        {mode !== 'writing' ? (
          <div className="prompt-kanji" lang="ja">
            {card.text}
          </div>
        ) : (
          <div className="writing-prompt">
            {settings.prompt !== 'reading' && <strong><Gloss meanings={card.meanings} lang={settings.language} /></strong>}
            {settings.prompt !== 'meaning' && (
              <span lang="ja">{card.readings.map(prettyKana).join('、')}</span>
            )}
          </div>
        )}
        {mode === 'writing' ? (
          <Writing
            key={card.text}
            kanji={kanji.find((k) => k.char === card.text)!}
            settings={settings}
            done={answer}
            result={result}
            next={next}
            last={index + 1 === deck.length}
          />
        ) : result !== null ? (
          <>
            <div className={'feedback ' + (result ? 'correct' : 'incorrect')} role="status">
              {result ? <Check size={18} /> : <RotateCcw size={18} />}{' '}
              {result ? 'Correct' : 'Review this card'}
            </div>
            <p className="solution">
              <Gloss meanings={card.meanings} lang={settings.language} />{' '}
              <span lang="ja">{card.readings.map(prettyKana).join('、')}</span>
            </p>
            <button className="primary" onClick={next}>
              {index + 1 === deck.length ? 'Finish session' : 'Next card'}
            </button>
          </>
        ) : typedReading ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (typed.trim())
                answer(card.readings.some((r) => cleanKana(r) === cleanKana(typed)));
            }}
          >
            <label htmlFor="reading-answer">Enter one reading in kana</label>
            <input
              id="reading-answer"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              lang="ja"
            />
            <button className="primary" disabled={!typed.trim()}>
              Check reading
            </button>
          </form>
        ) : (
          <div className="choices">
            {options.map((o, i) => (
              <button key={o.text} onClick={() => answer(o.correct)}>
                <small>{String.fromCharCode(65 + i)}</small>
                <span lang={mode === 'reading' ? 'ja' : meaningLanguage} dir="auto">{o.text}</span>
              </button>
            ))}
          </div>
        )}
      </section>
      {result !== null && (
        <ReviewEntry key={card.text} text={card.text} kanji={kanji} lang={settings.language} reviews={reviews} />
      )}
    </DetailBatchContext.Provider>
  );
}
