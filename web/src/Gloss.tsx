import { resolveMeanings, type Language, type Meanings } from './model';

export function Gloss({ meanings, lang, firstOnly = false }: {
  meanings: Meanings;
  lang: Language;
  firstOnly?: boolean;
}) {
  const { language, values } = resolveMeanings(meanings, lang);
  if (!values.length) return <span lang="en">No meaning listed.</span>;
  return (
    <span lang={language}>
      <bdi>{firstOnly ? values[0] : values.join(', ')}</bdi>
      {language !== lang && ' (English)'}
    </span>
  );
}
