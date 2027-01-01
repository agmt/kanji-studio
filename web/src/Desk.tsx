import { practiceModes } from './practiceModes';
import { Gloss } from './Gloss';
import {
  BookOpen,
  CalendarDays,
  ChevronRight,
  CirclePlay,
  Flame,
  Layers3,
  Target,
} from 'lucide-react';
import {
  dayKey,
  go,
  listName,
  modeNames,
  todayCount,
  type Kanji,
  type Mode,
  type Review,
  type Settings,
} from './model';

function streak(reviews: Review[]) {
  const days = new Set(reviews.map((r) => dayKey(new Date(r.date))));
  const d = new Date();
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let count = 0;
  while (days.has(dayKey(d))) {
    count++;
    d.setDate(d.getDate() - 1);
  }
  return count;
}
export function Tile({ k, settings }: { k: Kanji; settings: Settings }) {
  return (
    <a href={'#/kanji/' + k.char} className="kanji-tile">
      <div className="tile-glyph" lang="ja">
        {k.char}
      </div>
      <div className="tile-text">
        <strong>
          <Gloss meanings={k.meanings} lang={settings.language} firstOnly />
        </strong>
        <small>{k.strokes} strokes</small>
      </div>
    </a>
  );
}
export function Desk({
  kanji,
  settings,
  reviews,
}: {
  kanji: Kanji[];
  settings: Settings;
  reviews: Review[];
}) {
  const date = new Date();
  const today = todayCount(reviews);
  const lastMode: Mode = reviews.at(-1)?.mode || 'recognition';
  return (
    <>
      <header className="page-heading">
        <div className="heading-line">
          <span className="heading-mark" />
          <h1>Study desk</h1>
        </div>
        <div className="date">
          <CalendarDays size={16} />
          {date.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' })}
        </div>
      </header>
      <div className="desk-lead">
        <section className="hero">
          <div className="hero-content">
            <div className="hero-kicker">
              <span /> Daily session
            </div>
            <h2>Kanji practice</h2>
            <p>
              {listName(settings)} <i /> {modeNames[lastMode]} <i /> Up to 10 cards
            </p>
            <button onClick={() => go('practice/' + lastMode)}>
              <CirclePlay size={17} /> Start practice
            </button>
          </div>
        </section>
        <section className="panel activity">
          <h2>
            <Target size={18} /> Daily goal
          </h2>
          <div className="goal-num">
            {today}
            <span> / 10</span>
          </div>
          <p>cards reviewed today</p>
          <progress value={Math.min(today, 10)} max={10} aria-label="Daily goal" />
          <div className="streak">
            <Flame size={17} />
            <strong>{streak(reviews)} day</strong> streak
          </div>
        </section>
      </div>
      <section className="desk-section">
        <div className="section-head">
          <h2>Practice modes</h2>
        </div>
        <div className="mode-grid">
          {practiceModes.map(({ mode, icon: Icon, glyph, description }) => (
            <a href={'#/practice/' + mode} className={'mode-card ' + mode} key={mode}>
              <div className="card-art">
                <div className="icon-block">
                  <Icon size={22} />
                </div>
                <span lang="ja">{glyph}</span>
              </div>
              <h3>
                {modeNames[mode]}
                <ChevronRight size={17} />
              </h3>
              <p>{description}</p>
            </a>
          ))}
        </div>
      </section>
      <section className="desk-section">
        <div className="section-head">
          <h2>Kanji library</h2>
          <a href="#/library">
            Browse library <ChevronRight size={15} />
          </a>
        </div>
        <div className="library-preview">
          {['山', '川', '木', '月'].map((c) => (
            <Tile key={c} k={kanji.find((k) => k.char === c)!} settings={settings} />
          ))}
        </div>
        <div className="library-meta">
          <Layers3 size={15} /> {kanji.length.toLocaleString()} jōyō kanji <span>·</span>{' '}
          <BookOpen size={15} /> Dictionary &amp; stroke diagrams
        </div>
      </section>
    </>
  );
}
