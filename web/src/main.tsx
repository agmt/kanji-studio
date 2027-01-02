import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BookOpen,
  ChartNoAxesColumnIncreasing,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  HardDrive,
  LayoutDashboard,
  LibraryBig,
  Menu,
  Search,
  Settings2,
  X,
} from 'lucide-react';
import { Desk, Tile } from './Desk';
import { KanjiPage } from './KanjiEntry';
import { KanjiStyleContext, KanjiStyleControl, KanjiStyleSheet } from './KanjiStyle';
import { GradeOptions, StudyList } from './StudyList';
import { practiceModes } from './practiceModes';
import { Practice, ReadingTypeControl } from './Practice';
import {
  accuracy,
  cleanKana,
  readings,
  defaults,
  dictionaryUrl,
  getJson,
  resolveMeanings,
  languages,
  modeNames,
  type Kanji,
  type Language,
  type Mode,
  type Review,
  type Settings,
} from './model';
import { addReview, exportProgress, savedState, saveSettings } from './storage';
import './style.css';

const workspaceLinks = [
  { path: 'desk', label: 'Study desk', icon: LayoutDashboard },
  ...practiceModes.map(({ mode, icon }) => ({ path: 'practice/' + mode, label: modeNames[mode], icon })),
  { path: 'library', label: 'Kanji library', icon: LibraryBig },
  { path: 'progress', label: 'Progress', icon: ChartNoAxesColumnIncreasing },
];
const settingsLinks = [
  { path: 'settings', label: 'Settings', icon: Settings2 },
  { path: 'sources', label: 'Data sources', icon: Database },
];
const navigation = [...workspaceLinks, ...settingsLinks];

function Library({ kanji, settings }: { kanji: Kanji[]; settings: Settings }) {
  const [query, setQuery] = useState('');
  const [grade, setGrade] = useState(0);
  const [page, setPage] = useState(0);
  const needle = query.toLocaleLowerCase().trim();
  const kana = cleanKana(needle);
  const items = kanji.filter(
    (k) =>
      (!grade || k.grade === grade) &&
      ([k.char, ...resolveMeanings(k.meanings, settings.language).values].some((v) =>
        v.toLocaleLowerCase().includes(needle)
      ) || readings(k).some((r) => r.includes(needle) || (kana && cleanKana(r).includes(kana))))
  );
  const pages = Math.ceil(items.length / 48);
  return (
    <>
      <header className="page-heading">
        <h1>Kanji library</h1>
      </header>
      <div className="library-controls">
        <label className="search">
          <Search size={18} />
          <input
            aria-label="Search kanji"
            placeholder="Search by kanji, meaning, or reading"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <select
          aria-label="Filter by school grade"
          value={grade}
          onChange={(e) => {
            setGrade(+e.target.value);
            setPage(0);
          }}
        >
          <GradeOptions />
        </select>
      </div>
      <div className="section-head">
        <p className="meta">{items.length.toLocaleString()} kanji</p>
      </div>
      <div className="library-grid">
        {items.slice(page * 48, (page + 1) * 48).map((k) => (
          <Tile key={k.char} k={k} settings={settings} />
        ))}
      </div>
      {!items.length && <p>No kanji match this search.</p>}
      {pages > 1 && (
        <div className="pagination">
          <button onClick={() => setPage((p) => p - 1)} disabled={!page}>
            <ChevronLeft size={16} /> Previous
          </button>{' '}
          Page {page + 1} of {pages}{' '}
          <button onClick={() => setPage((p) => p + 1)} disabled={page + 1 === pages}>
            Next <ChevronRight size={16} />
          </button>
        </div>
      )}
    </>
  );
}
function LanguageControl({ settings, change }: { settings: Settings; change: (s: Settings) => void }) {
  return (
    <label>
      Language for meanings
      <select
        value={settings.language}
        onChange={(e) => change({ ...settings, language: e.target.value as Language })}
      >
        {Object.entries(languages).map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
function Preferences({ kanji, settings, change }: {
  kanji: Kanji[];
  settings: Settings;
  change: (s: Settings) => void;
}) {
  const covered = kanji.filter((k) => k.meanings[settings.language]?.length).length;
  function threshold(key: 'endpointPrecision' | 'formPrecision', label: string) {
    return (
      <label>
        <span>{label}</span>
        <span className="quality-threshold">
          <input type="range" min={0} max={100} step={1} value={settings[key]}
            aria-label={label} aria-valuetext={settings[key] + '%'}
            onChange={(e) => change({ ...settings, [key]: e.currentTarget.valueAsNumber })} />
          <strong>{settings[key]}%</strong>
        </span>
      </label>
    );
  }
  function field(key: 'recognition' | 'reading' | 'prompt', label: string, options: ReactNode) {
    return (
      <label>
        {label}
        <select
          value={settings[key]}
          onChange={(e) =>
            change({ ...settings, [key]: e.target.value })
          }
        >
          {options}
        </select>
      </label>
    );
  }
  return (
    <>
      <header className="page-heading">
        <h1>Settings</h1>
      </header>
      <section className="panel preferences">
        <h2>Practice preferences</h2>
        <LanguageControl settings={settings} change={change} />
        {covered < kanji.length && (
          <p className="meta">{languages[settings.language]} meanings cover {covered.toLocaleString()} of {kanji.length.toLocaleString()} study kanji. The rest use English.</p>
        )}
        <div>
          <KanjiStyleControl />
          <span className="style-sample" lang="ja">山水</span>
          <p className="muted">Characters without a seal form use normal type. Writing practice uses modern Japanese strokes.</p>
        </div>
        <StudyList settings={settings} change={change} kanji={kanji} />
        {field(
          'recognition',
          'Recognition prompts',
          <>
            <option value="kanji">Single kanji</option>
            <option value="words">Compound words</option>
          </>
        )}
        <ReadingTypeControl settings={settings} change={change} />
        {field(
          'reading',
          'Reading answers',
          <>
            <option value="choice">Multiple choice</option>
            <option value="type">Type a reading in kana</option>
          </>
        )}
        {field(
          'prompt',
          'Writing prompts',
          <>
            <option value="both">Meaning and Japanese reading</option>
            <option value="meaning">Meaning only</option>
            <option value="reading">Japanese reading only</option>
          </>
        )}
        <h3>Minimum stroke quality</h3>
        <p className="muted">Higher percentages require a closer match. Each stroke must meet both minimums and follow the model’s direction and order.</p>
        {threshold('endpointPrecision', 'Start and end placement')}
        {threshold('formPrecision', 'Stroke shape')}
      </section>
    </>
  );
}
function Progress({ reviews, settings }: { reviews: Review[]; settings: Settings }) {
  const [limit, setLimit] = useState(15);
  return (
    <>
      <header className="page-heading">
        <h1>Your progress</h1>
        <button className="secondary" onClick={() => exportProgress(reviews, settings)}>
          <Download size={17} /> Export JSON
        </button>
      </header>
      <div className="stat-grid">
        {[
          ['Cards reviewed', reviews.length],
          ['First-try accuracy', accuracy(reviews)],
          ['Study days', new Set(reviews.map((r) => new Date(r.date).toDateString())).size],
        ].map(([l, v]) => (
          <div className="panel" key={l}>
            <span>{l}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <section className="panel history">
        <h2>Review history</h2>
        {reviews.length ? (
          <>
            <div className="history-list">
              {[...reviews]
                .reverse()
                .slice(0, limit)
                .map((r) => (
                  <div key={r.id}>
                    <strong lang="ja">{r.text}</strong>
                    <span>
                      {modeNames[r.mode]}
                      <small>{new Date(r.date).toLocaleString()}</small>
                    </span>
                    <span className={r.correct ? 'good' : 'muted'}>
                      {r.correct ? 'Correct' : 'Needs practice'}
                      {r.mode === 'writing' && r.drawingQuality !== undefined && <small>Drawing quality {r.drawingQuality}%</small>}
                    </span>
                  </div>
                ))}
            </div>
            {limit < reviews.length && (
              <button onClick={() => setLimit((n) => n + 30)}>Show more</button>
            )}
          </>
        ) : (
          <p>Complete a practice card to see your first review here.</p>
        )}
      </section>
    </>
  );
}
function Sources() {
  return (
    <>
      <header className="page-heading">
        <h1>Data sources</h1>
      </header>
      <section className="panel sources">
        <h2>Dictionary entries</h2>
        <p>
          KANJIDIC2 supplies readings, grades, and additional meanings. JMdict supplies example words and
          compound prompts with their English meanings. The Electronic Dictionary Research and
          Development Group publishes both dictionaries. The app selects and reformats entries from
          jmdict-simplified release 3.6.2+20261228215504.
        </p>
        <p>
          <a href="https://www.edrdg.org/wiki/index.php/KANJIDIC_Project">KANJIDIC2</a> ·{' '}
          <a href="https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project">JMdict</a>{' '}
          · <a href="https://www.edrdg.org/edrdg/licence.html">EDRDG licence and credits</a>
        </p>
        <h2>Study lists</h2>
        <p>JLPT levels follow Jonathan Waller’s unofficial kanji lists. Popularity uses KANJIDIC2 newspaper ranks for kanji and FrequencyWords subtitle ranks for compounds. <a href={dictionaryUrl('ATTRIBUTION.md')}>Study list sources and licences</a></p>
        <h2>Wikipedia kanji meanings</h2>
        <p>
          Wikipedia contributors supply individual-kanji meanings. Coverage varies by language.
          The download contains the original language columns for all 2,136 study kanji.
        </p>
        <p>
          <a href={dictionaryUrl('wikipedia-kanji.tsv')} download>Download kanji meanings (TSV)</a> ·{' '}
          <a href={dictionaryUrl('ATTRIBUTION.md')}>Wikipedia revisions and credits</a> ·{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>
        </p>
        <h2>Word meanings in other languages</h2>
        <p>
          Wiktionary contributors supply the meanings of words in the 16 languages besides English,
          through Kaikki’s Wiktionary extracts. A word takes its definition from the
          Wiktionary of the learner's language, and otherwise a translation from the Japanese
          Wiktionary. The app matches each spelling to its JMdict entry.
        </p>
        <p>
          <a href="https://kaikki.org/">Kaikki dictionaries</a> ·{' '}
          <a href={dictionaryUrl('wiktionary-headwords.tsv')}>Wiktionary headword credits</a> ·{' '}
          <a href={dictionaryUrl('ATTRIBUTION.md')}>Pinned dictionaries and credits</a> ·{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>
        </p>
        <h2>Stroke drawings and parts</h2>
        <p>
          Stroke shapes, order, direction, and component ranges are extracted from KanjiVG release
          r20260714 by Ulrich Apel and contributors.
        </p>
        <p>
          <a href="https://kanjivg.tagaini.net/">KanjiVG</a> ·{' '}
          <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>
        </p>
        <h2>Seal script</h2>
        <p>
          The Shuowen Seal typeface combines Kaiyuan Small Seal outlines with forms from Taiwan’s
          CNS11643 collection. Choosing Seal script loads the required glyphs from jsDelivr.
        </p>
        <p>
          數位發展部，CNS11643中文標準交換碼全字庫網站，
          <a href="https://www.cns11643.gov.tw">https://www.cns11643.gov.tw</a>
        </p>
        <p>
          <a href="https://github.com/Ivan666jjj/zhuanshu-tools/tree/0f5adbc5509ce2c488e0c98fd824b7e092ae8b9a">Shuowen Seal sources</a> ·{' '}
          <a href="./THIRD_PARTY_NOTICES.txt">Font credits and licences</a>
        </p>
        <h2>Adapted study data</h2>
        <p>
          Wikipedia meanings and the Japanese–English dictionary adaptations use{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.{' '}
          <a href={dictionaryUrl('ATTRIBUTION.md')}>Download source credits and terms</a>
        </p>
        <p>
          <a href="./THIRD_PARTY_NOTICES.txt">Software and font licences</a>
        </p>
      </section>
    </>
  );
}
function routeParts() {
  try {
    return decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
  } catch {
    return ['invalid'];
  }
}
function App() {
  const [route, setRoute] = useState(routeParts);
  const [mobile, setMobile] = useState(false);
  const [kanji, setKanji] = useState<Kanji[]>([]);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  const [warning, warn] = useState('');
  const [reviews, setReviews] = useState<Review[]>([]);
  const [settings, setSettings] = useState(defaults);
  const [retry, setRetry] = useState(0);
  const settingsRevision = useRef(0);
  const unsavedSettings = useRef(false);
  useEffect(() => {
    const changed = () => {
      setRoute(routeParts());
      setMobile(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  useEffect(() => {
    let live = true;
    setError(false);
    getJson<Kanji[]>('index.json').then(
      (k) => {
        if (live) setKanji(k);
      },
      () => {
        if (live) setError(true);
      }
    );
    return () => {
      live = false;
    };
  }, [retry]);
  useEffect(() => {
    // Refresh completed writes made in other tabs when returning to this one.
    function reload() {
      const revision = settingsRevision.current;
      savedState()
        .then(
          (s) => {
            setReviews((current) => {
              const merged = new Map([...s.reviews, ...current].map((r) => [r.id, r]));
              return [...merged.values()].sort((a, b) => a.date.localeCompare(b.date));
            });
            if (revision === settingsRevision.current && !unsavedSettings.current)
              setSettings((current) =>
                JSON.stringify(current) === JSON.stringify(s.settings) ? current : s.settings
              );
          },
          () =>
            warn('Browser storage is unavailable. Export this session from Progress to keep it.')
        )
        .finally(() => setReady(true));
    }
    reload();
    window.addEventListener('focus', reload);
    return () => window.removeEventListener('focus', reload);
  }, []);
  const record = (r: Review) => {
    setReviews((prev) => [...prev, r]);
    addReview(r).catch(() =>
      warn('This browser could not save a review. Export your progress before closing.')
    );
  };
  const change = (s: Settings) => {
    const revision = ++settingsRevision.current;
    unsavedSettings.current = true;
    setSettings(s);
    saveSettings(s).then(
      () => {
        if (revision === settingsRevision.current) unsavedSettings.current = false;
      },
      () => warn('This browser could not save your settings.')
    );
  };
  const { kanjiStyle } = settings;
  const [raw, id] = route;
  const page = raw || 'desk';
  const mode: Mode = Object.hasOwn(modeNames, id) ? (id as Mode) : 'recognition';
  const k = page === 'kanji' ? kanji.find((c) => c.char === id) : undefined;
  const activePath = page === 'practice' ? 'practice/' + mode : page === 'kanji' ? 'library' : page;
  const navItem = (n: (typeof navigation)[number]) => (
    <a
      key={n.path}
      href={'#/' + n.path}
      aria-current={activePath === n.path ? 'page' : undefined}
      onClick={() => setMobile(false)}
    >
      <n.icon size={19} />
      {n.label}
    </a>
  );
  return (
    <div className="app">
      <div className="mobile-bar">
        <a href="#/desk" className="brand">
          <span className="seal" lang="ja">
            字
          </span>
          Kanji Studio
        </a>
        <button
          aria-label="Toggle navigation"
          aria-expanded={mobile}
          onClick={() => setMobile(!mobile)}
        >
          {mobile ? <X /> : <Menu />}
        </button>
      </div>
      {mobile && (
        <button className="scrim" aria-label="Close navigation" onClick={() => setMobile(false)} />
      )}
      <aside className={mobile ? 'sidebar open' : 'sidebar'}>
        <a href="#/desk" className="brand">
          <span className="seal" lang="ja">
            字
          </span>
          Kanji Studio
        </a>
        <div className="nav-label">Workspace</div>
        <nav aria-label="Workspace">{workspaceLinks.map(navItem)}</nav>
        <div className="side-bottom">
          <nav aria-label="Preferences and credits">{settingsLinks.map(navItem)}</nav>
          <div className="storage-note">
            <HardDrive size={17} />
            <span>
              {warning ? 'Session storage only' : 'Local workspace'}
              <small>{warning ? 'Export to keep progress' : 'Saved on this device'}</small>
            </span>
          </div>
        </div>
      </aside>
      <KanjiStyleContext.Provider
        value={{
          style: kanjiStyle,
          changeStyle: (style) => change({ ...settings, kanjiStyle: style }),
        }}
      >
        <KanjiStyleSheet style={kanjiStyle} />
        <main data-kanji-style={kanjiStyle}>
          <div className="content">
            <div className="workspace-bar">
              <div className="breadcrumb">
                <BookOpen size={15} /> Workspace <ChevronRight size={13} />
                <span>{navigation.find((n) => n.path === activePath)?.label || 'Page'}</span>
              </div>
              {ready && kanji.length > 0 && workspaceLinks.some((n) => n.path === activePath) && (
                <div className="workspace-controls">
                  <LanguageControl settings={settings} change={change} />
                  <KanjiStyleControl />
                </div>
              )}
            </div>
            {warning && (
              <p role="alert" className="notice">
                {warning}
              </p>
            )}
            {error ? (
              <button onClick={() => setRetry((n) => n + 1)}>Retry loading the library</button>
            ) : !kanji.length || !ready ? (
              <p>Opening your study desk…</p>
            ) : page === 'desk' ? (
              <Desk kanji={kanji} settings={settings} reviews={reviews} />
            ) : page === 'library' ? (
              <Library kanji={kanji} settings={settings} />
            ) : page === 'practice' ? (
              <Practice mode={mode} kanji={kanji} settings={settings} change={change}
                reviews={reviews} record={record} />
            ) : k ? (
              <KanjiPage key={k.char} k={k} lang={settings.language} reviews={reviews} />
            ) : page === 'settings' ? (
              <Preferences kanji={kanji} settings={settings} change={change} />
            ) : page === 'progress' ? (
              <Progress reviews={reviews} settings={settings} />
            ) : page === 'sources' ? (
              <Sources />
            ) : (
              <p>
                Page unavailable. <a href="#/desk">Return to study desk</a>
              </p>
            )}
          </div>
        </main>
      </KanjiStyleContext.Provider>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
