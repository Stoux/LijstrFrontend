/**
 * Dev-only fixture for the list-engine spike: a fake group snapshot the size of the real one
 * (about 1,917 films x 16 reviewers). Fictional people and titles, seeded so every run and every
 * test sees the same list.
 */

export interface SpikeMember {
  id: number;
  name: string;
  initials: string;
}

/** Flags per reviewer: bits 0-1 the watch state, then bookmark, review, rewatch. */
export const SEEN = 1;
export const NOT_SEEN = 2;
export const UNSURE = 3;
export const BOOKMARK = 4;
export const REVIEW = 8;
export const REWATCH = 16;

/**
 * One compact row as the backend snapshot will send it: id, title, year, IMDb x10, Metacritic
 * (0 = none), discussion count, then per reviewer slot the score x10 (0 = none), the flags and
 * the day number of their last activity (0 = none).
 */
export type SpikeRow = [
  id: number,
  title: string,
  year: number,
  imdb: number,
  mc: number,
  discussion: number,
  scores: number[],
  flags: number[],
  days: number[],
];

export interface SpikeDto {
  version: number;
  today: number;
  members: SpikeMember[];
  titles: SpikeRow[];
  /** Size of the full list; a head response carries only the first rows. */
  total: number;
}

const NAMES = [
  'Robin',
  'Noor',
  'Bram',
  'Isa',
  'Tim',
  'Femke',
  'Luuk',
  'Eva',
  'Sem',
  'Lieke',
  'Ruben',
  'Anouk',
  'Milan',
  'Yara',
  'Koen',
  'Saar',
];
// one per letter, so a title sort fills the whole A-Z rail like the real list does
const WORDS_A = [
  'Amber',
  'Broken',
  'Cold',
  'Dark',
  'Electric',
  'Final',
  'Golden',
  'Hidden',
  'Iron',
  'Jade',
  'Kind',
  'Last',
  'Midnight',
  'Northern',
  'Open',
  'Paper',
  'Quiet',
  'Red',
  'Silent',
  'True',
  'Upper',
  'Velvet',
  'Wild',
  'Xenon',
  'Young',
  'Zero',
];
const WORDS_B = [
  'Harbor',
  'Summer',
  'Signal',
  'River',
  'Empire',
  'Garden',
  'Machine',
  'Night',
  'Horizon',
  'Island',
  'Protocol',
  'Winter',
  'Kingdom',
  'Station',
  'Letter',
  'Frontier',
  'Mirror',
  'Orchard',
  'Comet',
  'Engine',
];
const OPENERS = ['The ', '', '', 'A ', '', 'Night of the ', 'Return to the ', ''];
const SEQUELS = ['', '', '', '', ' 2', ': Part II', ' Returns', ': Origins'];

export const SPIKE_TODAY = Math.floor(Date.UTC(2026, 11, 12) / 86_400_000);

/** Small fast seeded PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function generateFixture({ titles = 1917, members = 16, seed = 7 } = {}): SpikeDto {
  const random = mulberry32(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];

  const people: SpikeMember[] = Array.from({ length: members }, (_, id) => {
    const name = NAMES[id % NAMES.length] + (id >= NAMES.length ? ` ${id}` : '');
    return { id: id + 1, name, initials: name.slice(0, 2).toUpperCase() };
  });
  // slot 0 is you; everyone else rates somewhere between rarely and almost everything
  const rate = people.map((_, slot) => (slot === 0 ? 0.55 : 0.08 + random() * 0.6));

  const rows: SpikeRow[] = [];
  for (let i = 0; i < titles; i++) {
    const quality = 4 + random() * 5;
    const popularity = random();
    const title =
      random() < 0.04
        ? `${2 + Math.floor(random() * 98)} ${pick(WORDS_B)}s`
        : `${pick(OPENERS)}${pick(WORDS_A)} ${pick(WORDS_B)}${pick(SEQUELS)}`;
    const scores: number[] = [];
    const flags: number[] = [];
    const days: number[] = [];
    for (let slot = 0; slot < members; slot++) {
      let score = 0;
      let flag: number;
      if (random() < rate[slot] * (0.4 + popularity)) {
        score = clamp(Math.round((quality + gauss() * 1.2) * 10), 10, 100);
        flag = SEEN | (random() < 0.3 ? REVIEW : 0) | (random() < 0.05 ? REWATCH : 0);
      } else {
        const u = random();
        flag = u < 0.12 ? NOT_SEEN : u < 0.16 ? UNSURE : u < 0.24 ? BOOKMARK : u < 0.3 ? SEEN : 0;
      }
      scores.push(score);
      flags.push(flag);
      // activity skews recent: a handful this week, most of it years ago
      days.push(score || flag ? SPIKE_TODAY - Math.floor(-Math.log(1 - random()) * 500) : 0);
    }
    rows.push([
      i + 1,
      title,
      1950 + Math.floor(Math.sqrt(random()) * 77),
      clamp(Math.round(quality * 10 + gauss() * 6), 10, 95),
      random() < 0.1 ? 0 : clamp(Math.round(quality * 10 + gauss() * 12), 5, 100),
      random() < 0.4 ? 1 + Math.floor(random() * 14) : 0,
      scores,
      flags,
      days,
    ]);
  }
  return { version: 1, today: SPIKE_TODAY, members: people, titles: rows, total: titles };
}
