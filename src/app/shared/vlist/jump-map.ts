export interface BucketOf {
  key: string;
  /** Rail text: "M", "'90", "Wk". */
  short: string;
  /** Chip and bubble text: "Deze week". */
  label: string;
}

export interface Bucket extends BucketOf {
  firstIndex: number;
}

/** One pass over the sorted list: a bucket starts wherever the key changes. */
export function buildJumpMap(count: number, bucketOf: (index: number) => BucketOf): Bucket[] {
  const map: Bucket[] = [];
  let last: string | undefined;
  for (let i = 0; i < count; i++) {
    const bucket = bucketOf(i);
    if (bucket.key !== last) {
      map.push({ ...bucket, firstIndex: i });
      last = bucket.key;
    }
  }
  return map;
}

/** The bucket holding `index` (binary search on `firstIndex`). */
export function bucketAt(map: readonly Bucket[], index: number): Bucket | undefined {
  let lo = 0;
  let hi = map.length - 1;
  let found: Bucket | undefined;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (map[mid].firstIndex <= index) {
      found = map[mid];
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

function slot(map: readonly Bucket[], fraction: number): number {
  return Math.min(0.9999, Math.max(0, fraction)) * map.length;
}

/** A tap on the rail: the start of the bucket under the finger. */
export function bucketStartAt(map: readonly Bucket[], fraction: number): number {
  return map.length ? map[Math.floor(slot(map, fraction))].firstIndex : 0;
}

/**
 * A drag on the rail: buckets keep equal slots, and the position inside a slot walks through
 * that bucket's rows, so a slow drag passes every row (the activity sort has only four buckets).
 */
export function scrubIndex(map: readonly Bucket[], count: number, fraction: number): number {
  if (!map.length) {
    return 0;
  }
  const pos = slot(map, fraction);
  const b = Math.floor(pos);
  const from = map[b].firstIndex;
  const to = map[b + 1]?.firstIndex ?? count;
  return from + Math.floor((pos - b) * (to - from));
}
