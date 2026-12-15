import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

function shuowenSupportedKanji() {
  const css = readFileSync('web/assets/tenshotai/shuowen-seal.css', 'utf8');
  const characters = new Set<string>();
  // generate-seal-stylesheet.ts writes one explicit U+ code point per study kanji.
  for (const [, ranges] of css.matchAll(/unicode-range:\s*([^;]+);/g)) {
    for (const token of ranges.split(',')) {
      const match = /^U\+([0-9A-F]+)$/i.exec(token.trim());
      if (!match) throw new Error(`Unexpected Shuowen Seal code point: ${token}`);
      characters.add(String.fromCodePoint(parseInt(match[1], 16)));
    }
  }
  if (!characters.size) throw new Error('No kanji in the Shuowen Seal stylesheet');
  return [...characters].sort().join('');
}

export default defineConfig(({ isPreview }) => ({
  base: './',
  publicDir: 'build',
  // The first stamp line fingerprints the inputs used to build the dictionary.
  define: isPreview ? {} : {
    __SHUOWEN_SUPPORTED_KANJI__: JSON.stringify(shuowenSupportedKanji()),
    __DICTIONARY_REVISION__: JSON.stringify(readFileSync('.cache/study-data.stamp', 'utf8').split('\n', 1)[0]),
  },
  build: { chunkSizeWarningLimit: 750 },
}));
