const ARTICLES = new Set(['de', 'het', 'een', 'the', 'a', 'an']);

/**
 * Group badge text: a short all-caps word in the name wins ("De Lijstr OG" → "OG"), else the
 * first letters of the first two words that aren't articles ("Seriefanaten" → "SE").
 */
export function monogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const caps = words.find(
    (w) => w.length <= 3 && w.length >= 2 && w === w.toUpperCase() && /\p{L}/u.test(w),
  );
  if (caps) {
    return caps;
  }
  const meaningful = words.filter((w) => !ARTICLES.has(w.toLowerCase()));
  if (meaningful.length >= 2) {
    return (meaningful[0][0] + meaningful[1][0]).toUpperCase();
  }
  return (meaningful[0] ?? words[0] ?? '?').slice(0, 2).toUpperCase();
}
