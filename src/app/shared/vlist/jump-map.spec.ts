import { type Bucket, bucketAt, bucketStartAt, buildJumpMap, scrubIndex } from './jump-map';

describe('jump map', () => {
  const letters = ['A', 'A', 'A', 'B', 'D', 'D', 'D', 'D', 'D', 'D'];
  const map = buildJumpMap(letters.length, (i) => ({
    key: letters[i],
    short: letters[i],
    label: `Letter ${letters[i]}`,
  }));

  it('starts a bucket wherever the key changes', () => {
    expect(map.map((b) => [b.key, b.firstIndex])).toEqual([
      ['A', 0],
      ['B', 3],
      ['D', 4],
    ]);
    expect(map[2].label).toBe('Letter D');
  });

  it('finds the bucket of an index', () => {
    expect(bucketAt(map, 0)?.key).toBe('A');
    expect(bucketAt(map, 2)?.key).toBe('A');
    expect(bucketAt(map, 3)?.key).toBe('B');
    expect(bucketAt(map, 9)?.key).toBe('D');
    expect(bucketAt([], 3)).toBeUndefined();
  });

  it('taps go to the start of the bucket under the finger', () => {
    // three equal slots on the rail
    expect(bucketStartAt(map, 0)).toBe(0);
    expect(bucketStartAt(map, 0.5)).toBe(3);
    expect(bucketStartAt(map, 0.9)).toBe(4);
    expect(bucketStartAt(map, 1.5)).toBe(4);
    expect(bucketStartAt(map, -1)).toBe(0);
    expect(bucketStartAt([], 0.5)).toBe(0);
  });

  it('drags walk through the rows inside a bucket', () => {
    const big: Bucket[] = [
      { key: 'week', short: 'Wk', label: '', firstIndex: 0 },
      { key: 'old', short: 'Old', label: '', firstIndex: 10 },
    ];
    // the second half of the rail is "old": rows 10..1009
    expect(scrubIndex(big, 1010, 0.5)).toBe(10);
    expect(scrubIndex(big, 1010, 0.75)).toBe(510);
    expect(scrubIndex(big, 1010, 1)).toBeLessThan(1010);
    expect(scrubIndex(big, 1010, 0.25)).toBe(5);
    expect(scrubIndex([], 10, 0.5)).toBe(0);
  });
});
