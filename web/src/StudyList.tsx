import { useState, type FormEvent, type ReactNode } from 'react';
import { gradeName, listNames, type Kanji, type Settings } from './model';

export function GradeOptions() {
  return [0, 1, 2, 3, 4, 5, 6, 8].map((grade) => (
    <option key={grade} value={grade}>{gradeName(grade)}</option>
  ));
}

type Props = { settings: Settings; kanji: Kanji[]; change: (s: Settings) => void };

function CustomLists({ settings, kanji, change }: Props) {
  const { customLists, customList } = settings;
  const selected = customLists.find((list) => list.name === customList);
  const [editing, setEditing] = useState<'new' | Settings['customLists'][number] | null>(customLists.length ? null : 'new');
  // A focus refresh can change the selected list while a draft is open.
  const original = editing && editing !== 'new' ? editing : null;
  const target = original && customLists.find((list) => list.name === original.name && list.kanji === original.kanji);
  const stale = !!original && !target;
  const [name, setName] = useState('');
  const [members, setMembers] = useState('');
  const [error, setError] = useState('');
  function edit(action: 'new' | 'edit') {
    setName(action === 'edit' ? customList : '');
    setMembers(action === 'edit' ? selected!.kanji : '');
    setError('');
    setEditing(action === 'edit' ? selected! : 'new');
  }
  function save(e: FormEvent) {
    e.preventDefault();
    if (stale) return;
    const title = name.trim();
    const chars = [...new Set(members.replace(/[\s,、，]+/gu, ''))];
    const known = new Set(kanji.map((k) => k.char));
    const unknown = chars.filter((c) => !known.has(c));
    if (!title || !chars.length) return setError('Enter a name and at least one kanji.');
    if (unknown.length) return setError('Outside the study library: ' + unknown.join(' '));
    if (customLists.some((l) => l.name === title && l !== target))
      return setError('A list already uses that name.');
    const list = { name: title, kanji: chars.join('') };
    const lists = editing === 'new'
      ? [...customLists, list]
      : customLists.map((l) => l === target ? list : l);
    change({ ...settings, customList: title, customLists: lists });
    setEditing(null);
  }
  return (
    <>
      {customLists.length > 0 && (
        <>
          <label>Saved list
            <select value={target?.name ?? customList} onChange={(e) => {
              setEditing(null);
              change({ ...settings, customList: e.target.value });
            }}>
              {customLists.map((list) => <option key={list.name}>{list.name}</option>)}
            </select>
          </label>
          {!editing && <>
            <button onClick={() => edit('new')}>New list</button>
            <button onClick={() => edit('edit')}>Edit list</button>
          </>}
        </>
      )}
      {editing && <form className="list-editor" onSubmit={save}>
        <label>List name<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
        <label>Kanji<textarea value={members} onChange={(e) => setMembers(e.target.value)} lang="ja" placeholder="山 川 火" spellCheck={false} required /></label>
        {stale ? <p role="alert">This list changed in another tab. Copy your draft before cancelling.</p>
          : error && <p role="alert">{error}</p>}
        <div>
          <button className="primary" disabled={stale}>Save list</button>
          {(selected || original) && <button type="button" onClick={() => customLists.length ? setEditing(null) : edit('new')}>Cancel</button>}
          {target && <button type="button" onClick={() => {
            const lists = customLists.filter((l) => l !== target);
            change({ ...settings, customLists: lists, customList: lists[0]?.name || '' });
            if (lists.length) setEditing(null);
            else edit('new');
          }}>Delete list</button>}
        </div>
      </form>}
    </>
  );
}

export function StudyList({ children, ...props }: Props & { children?: ReactNode }) {
  const { settings, change } = props;
  return (
    <div className="study-list">
      <label>Study list
        <select value={settings.list} onChange={(e) => change({ ...settings, list: e.target.value as Settings['list'] })}>
          {Object.entries(listNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {settings.list === 'school' && <label>School grade
        <select value={settings.grade} onChange={(e) => change({ ...settings, grade: +e.target.value })}><GradeOptions /></select>
      </label>}
      {settings.list === 'jlpt' && <label>Estimated JLPT level
        <select value={settings.jlpt} onChange={(e) => change({ ...settings, jlpt: +e.target.value })}>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>N{n}</option>)}
        </select>
      </label>}
      {settings.list === 'custom' && <CustomLists {...props} />}
      {children}
      {settings.list === 'repetition' && <p>Solved cards in this mode and language, weakest first. Writing uses average drawing quality.</p>}
      {settings.list === 'all' && <p>Most frequent first. Includes unseen cards and cards below 70% recognition accuracy in this language.</p>}
    </div>
  );
}
