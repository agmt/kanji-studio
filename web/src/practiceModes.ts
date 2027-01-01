import { AudioLines, Eye, PencilLine } from 'lucide-react';

export const practiceModes = [
  {
    mode: 'recognition',
    icon: Eye,
    glyph: '見',
    description: 'Match a kanji or compound to its meaning.',
  },
  {
    mode: 'reading',
    icon: AudioLines,
    glyph: '読',
    description: 'Recall a reading in hiragana or katakana.',
  },
  {
    mode: 'writing',
    icon: PencilLine,
    glyph: '書',
    description: 'Draw each character in the correct stroke order.',
  },
] as const;
