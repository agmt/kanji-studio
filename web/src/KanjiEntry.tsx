import { createContext, useContext, useEffect, useState } from 'react';
import { Gloss } from './Gloss';
import { SealFallbackNote } from './KanjiStyle';
import { BookOpen, Layers3 } from 'lucide-react';
import {
  getDetail,
  gradeName,
  knowledgeByPrompt,
  type Review,
  type Detail,
  type Kanji,
  type Language,
  type Word,
} from './model';

export const DetailBatchContext = createContext<ReadonlySet<string>>(new Set());

export function useDetail({ char, batch }: Kanji) {
  const shared = useContext(DetailBatchContext);
  const grouped = batch !== undefined && shared.has(batch);
  const [result, set] = useState<{ char: string; data?: Detail; error?: boolean }>({ char });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    set({ char });
    getDetail(char, batch, grouped).then(
      (data) => {
        if (live) set({ char, data });
      },
      () => {
        if (live) set({ char, error: true });
      }
    );
    return () => {
      live = false;
    };
  }, [char, batch, grouped, retry]);
  return { ...(result.char === char ? result : {}), retry: () => setRetry((x) => x + 1) };
}

function Readings({ on, kun }: Pick<Kanji, 'on' | 'kun'>) {
  return (
    <div className="readings">
      <div>
        <h3>On’yomi</h3>
        <p lang="ja">{on.join('、') || '—'}</p>
      </div>
      <div>
        <h3>Kun’yomi</h3>
        <p lang="ja">{kun.join('、') || '—'}</p>
      </div>
    </div>
  );
}

function Examples({ char, words, lang }: { char: string; words: Word[]; lang: Language }) {
  const order = (w: Word) => (!w.meanings[lang] ? 2 : w.glossary?.includes(lang) ? 1 : 0);
  const localized = [...words].sort((a, b) => order(a) - order(b));
  const itself = localized.find((w) => w.text === char && w.meanings[lang]);
  const others = localized.filter((w) => w !== itself).slice(0, 4);
  return (
    <div className="examples">
      {[...(itself ? [itself] : []), ...others].map((word) => (
        <div key={word.id + word.text}>
          <strong lang="ja">{word.text}</strong>
          <span lang="ja">{word.kana}</span>
          <Gloss meanings={word.meanings} lang={lang} />
        </div>
      ))}
    </div>
  );
}

function Breakdown({ data, kanji, lang }: { data: Detail; kanji: Kanji; lang: Language }) {
  const [chosen, choose] = useState(-1);
  const part = data.parts[chosen];
  const entry = part?.entry ? data.entries?.[part.entry] : undefined;
  return (
    <>
      <div className="breakdown">
        <svg
          className="diagram"
          viewBox="0 0 109 109"
          aria-label={'Stroke diagram of ' + kanji.char}
        >
          <path className="gridlines" d="M54.5 0v109M0 54.5h109" />
          {data.paths.map((d, i) => (
            <path
              key={i}
              d={d}
              fill="none"
              stroke={
                part && (i + 1 < part.first || i + 1 > part.last)
                  ? '#cbd2da'
                  : part
                    ? '#bd4b36'
                    : '#28344a'
              }
              strokeWidth="3.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </svg>
        <div>
          <h3>
            <Layers3 size={18} /> Components
          </h3>
          {data.parts.length ? (
            <>
              <div className="part-list">
                <button aria-pressed={chosen === -1} onClick={() => choose(-1)}>
                  Whole kanji
                </button>
                {data.parts.map((p, i) => (
                  <button key={i} aria-pressed={chosen === i} onClick={() => choose(i)}>
                    <span lang="ja">{p.name}</span> {p.position}
                    {p.radical ? ' · radical' : ''}
                  </button>
                ))}
              </div>
              <small>
                {part
                  ? 'Strokes ' + part.first + '–' + part.last
                  : 'Select a component to see its strokes and dictionary details.'}
              </small>
            </>
          ) : (
            <p>This kanji is a single component.</p>
          )}
        </div>
      </div>
      {part && (
        <section className="component-entry" aria-label={'Component ' + part.name}>
          <h3>
            <span lang="ja">{part.name}</span>
            {part.entry && part.entry !== part.name && (
              <>
                {' '}
                · Dictionary form <span lang="ja">{part.entry}</span>
              </>
            )}
          </h3>
          {entry ? (
            <>
              <p>
                <Gloss meanings={entry.meanings} lang={lang} />
              </p>
              <Readings on={entry.on} kun={entry.kun} />
            </>
          ) : (
            <p>No standalone dictionary entry for this component.</p>
          )}
          <h3>
            {entry?.examples.length ? (
              'Example words'
            ) : (
              <>
                Example words with <span lang="ja">{kanji.char}</span>
              </>
            )}
          </h3>
          <Examples
            {...(entry?.examples.length
              ? { char: part.entry!, words: entry.examples }
              : { char: kanji.char, words: data.examples })}
            lang={lang}
          />
        </section>
      )}
    </>
  );
}

export function KanjiPage({
  k,
  lang,
  reviews,
  inline = false,
}: {
  k: Kanji;
  lang: Language;
  reviews: Review[];
  inline?: boolean;
}) {
  const detail = useDetail(k);
  const writing = knowledgeByPrompt(reviews, 'writing', lang).get(k.char);
  const title = (
    <>
      <span lang="ja">{k.char}</span> <span className="light-title"><Gloss meanings={k.meanings} lang={lang} firstOnly /></span>
    </>
  );
  return (
    <>
      {inline ? (
        <h2 className="entry-title">{title}</h2>
      ) : (
        <header className="page-heading">
          <div>
            <a href="#/library" className="backlink">
              Kanji library
            </a>
            <h1>{title}</h1>
          </div>
        </header>
      )}
      <section className="panel details">
        <div className="meta">
          {gradeName(k.grade)} <span>·</span> {k.strokes} strokes
        </div>
        {writing && <p>Writing knowledge for <span lang="ja">{k.char}</span> · {Math.round(writing.total / writing.attempts)}%</p>}
        <SealFallbackNote char={k.char} />
        <h2>Meanings</h2>
        <p>
          <Gloss meanings={k.meanings} lang={lang} />
        </p>
        <Readings on={k.on} kun={k.kun} />
        {detail.data ? (
          <>
            <Breakdown key={k.char} data={detail.data} kanji={k} lang={lang} />
            <h2>
              <BookOpen size={21} /> Example words
            </h2>
            <Examples char={k.char} words={detail.data.examples} lang={lang} />
          </>
        ) : detail.error ? (
          <button onClick={detail.retry}>Retry loading examples and strokes</button>
        ) : (
          <p>Loading examples and strokes…</p>
        )}
      </section>
    </>
  );
}
