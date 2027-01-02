import { openDB, type DBSchema } from 'idb';
import { defaults, type Review, type Settings } from './model';

interface StudyDB extends DBSchema {
  reviews: { key: string; value: Review };
  settings: { key: string; value: Settings };
}
function openStudyDB() {
  // A pull request preview shares its origin, and so its storage, with the published site.
  const preview = location.pathname.match(/\/pr-\d+\//)?.[0] ?? '';
  return openDB<StudyDB>('kanji-studio' + preview, 1, {
    upgrade(database) {
      database.createObjectStore('reviews', { keyPath: 'id' });
      database.createObjectStore('settings');
    },
  });
}
let connection: ReturnType<typeof openStudyDB> | undefined;
async function db() {
  return (connection ??= openStudyDB().catch((error) => {
    connection = undefined;
    throw error;
  }));
}
function minimumQuality(value: unknown, fallback: number) {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.min(100, Math.round(value)));
  switch (value) {
    case 'relaxed': return 50;
    case 'standard': return 70;
    case 'strict': return 85;
    default: return fallback;
  }
}
export async function savedState() {
  const database = await db();
  const [reviews, settings] = await Promise.all([
    database.getAll('reviews'),
    database.get('settings', 'study'),
  ]);
  return {
    reviews: reviews.sort((a, b) => a.date.localeCompare(b.date)),
    settings: {
      ...defaults, ...settings,
      endpointPrecision: minimumQuality(settings?.endpointPrecision, defaults.endpointPrecision),
      formPrecision: minimumQuality(settings?.formPrecision, defaults.formPrecision),
    },
  };
}
export async function addReview(review: Review) {
  await (await db()).put('reviews', review);
}
export async function saveSettings(settings: Settings) {
  const transaction = (await db()).transaction('settings', 'readwrite');
  const write = transaction.store.put(settings, 'study');
  // Start committing in this turn, before an immediate reload can close the database.
  transaction.commit?.();
  await Promise.all([write, transaction.done]);
}
export function exportProgress(reviews: Review[], settings: Settings) {
  const data = { version: 1, exportedAt: new Date().toISOString(), settings, reviews };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'kanji-studio-' + data.exportedAt.slice(0, 10) + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
