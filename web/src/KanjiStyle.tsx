import { createContext, useContext } from 'react';
import sealStylesheet from '../assets/tenshotai/shuowen-seal.css?url';
import type { Settings } from './model';

declare const __SHUOWEN_SUPPORTED_KANJI__: string;

type Style = Settings['kanjiStyle'];
export const KanjiStyleContext = createContext<{
  style: Style;
  changeStyle: (style: Style) => void;
} | null>(null);

export function KanjiStyleSheet({ style }: { style: Style }) {
  if (style === 'normal') return null;
  const href = style === 'seal'
    ? sealStylesheet
    : 'https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@400&display=swap';
  return <link rel="stylesheet" href={href} />;
}

export function KanjiStyleControl() {
  const preference = useContext(KanjiStyleContext)!;
  return (
    <label className="kanji-style-control">
      Kanji script
      <select value={preference.style} onChange={(e) => preference.changeStyle(e.target.value as Style)}>
        <option value="normal">Normal</option>
        <option value="seal">Seal script (tenshotai)</option>
        <option value="mincho">Minchō (serif)</option>
      </select>
    </label>
  );
}

export function SealFallbackNote({ char }: { char: string }) {
  const preference = useContext(KanjiStyleContext)!;
  if (preference.style !== 'seal' || __SHUOWEN_SUPPORTED_KANJI__.includes(char)) return null;
  return <p className="muted" role="note">Showing the normal form. A seal form is unavailable for this kanji.</p>;
}
