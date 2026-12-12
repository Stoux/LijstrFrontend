import { NOT_SEEN, REVIEW, SEEN, generateFixture } from './fixture';
import { cellOf } from './cells';
import { bucketOf, cardHeight, compareActivity, headOf, hydrate, sortIndices } from './spike-data';

describe('list spike data', () => {
  const dto = generateFixture();
  const records = hydrate(dto);
  const slots = [0, 1, 2, 3, 4, 5, 6];

  it('generates the real group size, the same every time', () => {
    expect(dto.titles).toHaveLength(1917);
    expect(dto.members).toHaveLength(16);
    expect(dto.titles[0][6]).toHaveLength(16);
    expect(generateFixture().titles[100]).toEqual(dto.titles[100]);
    expect(new Set(records.map((r) => r.letter)).size).toBe(27);
  });

  it('hydrates rows into records with typed arrays and sort keys', () => {
    const [record] = hydrate({
      ...dto,
      titles: [[9, 'The Quiet Orchard', 2001, 72, 70, 0, [74], [SEEN | REVIEW], [20000]]],
    });
    expect(record.sortTitle).toBe('quiet orchard');
    expect(record.letter).toBe('Q');
    expect(record.scores).toBeInstanceOf(Uint8Array);
    expect(record.days[0]).toBe(20000);
  });

  it('orders the head exactly like the full list (the swap must not move rows)', () => {
    const head = hydrate(headOf(dto, slots, 60));
    const full = sortIndices(records, 'activity', slots).slice(0, 60);
    expect(head.map((r) => r.id)).toEqual(full.map((i) => records[i].id));
  });

  it('sorts by activity with the id as tie-break, newest first', () => {
    const a = { id: 1, days: [10, 0] };
    const b = { id: 2, days: [0, 10] };
    expect(compareActivity(a, b, [0, 1])).toBeGreaterThan(0);
    expect(compareActivity(a, b, [0])).toBeLessThan(0);
  });

  it('sorts by title and by year', () => {
    const byTitle = sortIndices(records, 'title', slots).map((i) => records[i].sortTitle);
    expect(byTitle).toEqual([...byTitle].sort());
    const byYear = sortIndices(records, 'year', slots).map((i) => records[i].year);
    expect(byYear).toEqual([...byYear].sort((x, y) => y - x));
  });

  it('puts titles in buckets per sort', () => {
    const record = { ...records[0], letter: 'M', year: 1994 };
    expect(bucketOf(record, 'title', slots, dto.today).key).toBe('M');
    expect(bucketOf(record, 'year', slots, dto.today)).toEqual({
      key: '1990',
      short: "'90",
      label: '1990s',
    });
    const days = new Uint16Array(16);
    days[3] = dto.today - 3;
    expect(bucketOf({ ...record, days }, 'activity', slots, dto.today).key).toBe('week');
    days[3] = dto.today - 400;
    expect(bucketOf({ ...record, days }, 'activity', slots, dto.today).key).toBe('old');
  });

  it('computes card heights from the reviewers with data', () => {
    const empty = { ...records[0], scores: new Uint8Array(16), flags: new Uint8Array(16) };
    expect(cardHeight(empty, [1, 2, 3, 4, 5, 6])).toBe(96);
    const flags = new Uint8Array(16).fill(NOT_SEEN);
    expect(cardHeight({ ...empty, flags }, [1, 2, 3, 4, 5, 6])).toBe(122);
  });

  it('formats cells from lookup tables', () => {
    expect(cellOf(74, REVIEW)).toMatchObject({ kind: 'score', text: '7.4', review: true });
    expect(cellOf(0, NOT_SEEN).kind).toBe('no');
    expect(cellOf(0, 0).kind).toBe('none');
  });
});
