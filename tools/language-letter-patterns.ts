// Exclude untranslated glosses in editions with a distinct writing system.
const cyrillic = /[Ѐ-ӿ]/;
export const LETTERS: Partial<Record<string, RegExp>> = { ar: /[ؠ-ي]/, mk: cyrillic, ru: cyrillic, th: /[ก-๛]/, tt: cyrillic, uk: cyrillic };
export const LATIN = /[A-Za-zÀ-ɏ]/;
