import type { Answers, TitleVotes } from '../../core/api/models';

/** TMDB genre ids offered in the questions (names in i18n `movienight.genre.<id>`). */
export const GENRES = [28, 35, 18, 878, 53, 27, 16, 10749, 80] as const;

export const DEFAULT_ANSWERS: Answers = {
  seen: 'new',
  genres: [],
  noGenres: [],
  length: 'normal',
  where: 'now',
};

/** "kaas 42", "Kaas-42 " → "KAAS-42" (the API parses leniently too; this keeps URLs tidy). */
export function normalizeCode(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-');
}

export interface Ranked {
  titleId: number;
  yes: number[];
}

/** The final tally (`votes` only after done): most yes first, matches on top. */
export function ranked(votes: readonly TitleVotes[]): Ranked[] {
  return votes
    .filter((v) => v.yes.length > 0)
    .map((v) => ({ titleId: v.titleId, yes: v.yes }))
    .sort((a, b) => b.yes.length - a.yes.length || a.titleId - b.titleId);
}

/** Toggles an id in a list (multi-select answers). */
export function toggle(list: readonly number[], id: number): number[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

// ---- Samen kijken: the Venn picker ----

interface Ellipse {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot: number;
  /** where the person's name goes */
  lx: number;
  ly: number;
}

/** Layouts on a 300x280 canvas; four people need ellipses (circles can't make all 15 regions). */
export const VENN: Record<number, Ellipse[]> = {
  1: [{ cx: 150, cy: 140, rx: 95, ry: 95, rot: 0, lx: 150, ly: 34 }],
  2: [
    { cx: 112, cy: 140, rx: 85, ry: 85, rot: 0, lx: 70, ly: 46 },
    { cx: 188, cy: 140, rx: 85, ry: 85, rot: 0, lx: 230, ly: 46 },
  ],
  3: [
    { cx: 150, cy: 102, rx: 78, ry: 78, rot: 0, lx: 150, ly: 16 },
    { cx: 106, cy: 176, rx: 78, ry: 78, rot: 0, lx: 40, ly: 270 },
    { cx: 194, cy: 176, rx: 78, ry: 78, rot: 0, lx: 260, ly: 270 },
  ],
  4: [
    { cx: 112, cy: 162, rx: 118, ry: 64, rot: 45, lx: 22, ly: 70 },
    { cx: 150, cy: 128, rx: 118, ry: 64, rot: 45, lx: 92, ly: 18 },
    { cx: 150, cy: 128, rx: 118, ry: 64, rot: -45, lx: 208, ly: 18 },
    { cx: 188, cy: 162, rx: 118, ry: 64, rot: -45, lx: 278, ly: 70 },
  ],
};

export interface RegionLabel {
  mask: number;
  x: number;
  y: number;
}

const labelCache = new Map<number, RegionLabel[]>();

function inside(e: Ellipse, x: number, y: number): boolean {
  const a = (-e.rot * Math.PI) / 180;
  const dx = x - e.cx;
  const dy = y - e.cy;
  const u = dx * Math.cos(a) - dy * Math.sin(a);
  const v = dx * Math.sin(a) + dy * Math.cos(a);
  return (u / e.rx) ** 2 + (v / e.ry) ** 2 <= 1;
}

/**
 * Where each region's number goes: the grid point deepest inside it (a distance transform), so
 * thin regions still get a readable spot. Bit i of `mask` = inside person i's shape.
 */
export function regionLabels(people: number): RegionLabel[] {
  const cached = labelCache.get(people);
  if (cached) return cached;
  const shapes = VENN[people] ?? [];
  const width = 300;
  const height = 280;
  const step = 2;
  const cols = width / step;
  const rows = height / step;
  const mask = new Int16Array(cols * rows);
  const depth = new Int32Array(cols * rows).fill(-1);
  const queue: number[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      let m = 0;
      shapes.forEach((e, k) => {
        if (inside(e, i * step + 1, j * step + 1)) m |= 1 << k;
      });
      mask[j * cols + i] = m;
    }
  }
  const neighbours = (i: number, j: number) => [
    [i + 1, j],
    [i - 1, j],
    [i, j + 1],
    [i, j - 1],
  ];
  const outside = (a: number, b: number) => a < 0 || b < 0 || a >= cols || b >= rows;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const id = j * cols + i;
      if (neighbours(i, j).some(([a, b]) => outside(a, b) || mask[b * cols + a] !== mask[id])) {
        depth[id] = 0;
        queue.push(id);
      }
    }
  }
  // breadth-first; the iterator also visits what gets pushed during the loop
  for (const id of queue) {
    const i = id % cols;
    const j = Math.floor(id / cols);
    for (const [a, b] of neighbours(i, j)) {
      if (outside(a, b)) continue;
      const k = b * cols + a;
      if (depth[k] < 0 && mask[k] === mask[id]) {
        depth[k] = depth[id] + 1;
        queue.push(k);
      }
    }
  }
  const best = new Map<number, { d: number; x: number; y: number }>();
  for (let id = 0; id < mask.length; id++) {
    const m = mask[id];
    const b = best.get(m);
    if (m && (!b || depth[id] > b.d)) {
      best.set(m, { d: depth[id], x: (id % cols) * step + 1, y: Math.floor(id / cols) * step + 1 });
    }
  }
  const labels = [...best.entries()].map(([m, b]) => ({ mask: m, x: b.x, y: b.y }));
  labelCache.set(people, labels);
  return labels;
}

/** Bit i set = person i: the indexes in a mask. */
export function membersOf(mask: number, people: number): number[] {
  return Array.from({ length: people }, (_, i) => i).filter((i) => mask & (1 << i));
}

/** Every non-empty combination with titles, biggest group first. */
export function combos(
  counts: Readonly<Record<string, number>>,
  people: number,
): { mask: number; n: number; who: number[] }[] {
  return Object.entries(counts)
    .map(([mask, n]) => ({ mask: Number(mask), n, who: membersOf(Number(mask), people) }))
    .filter((c) => c.n > 0)
    .sort((a, b) => b.who.length - a.who.length || b.n - a.n);
}
