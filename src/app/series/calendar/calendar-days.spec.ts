import type { CalendarItem } from '../data/series-models';
import { addDays, dayKey, groupByDay, itemDay, monthGrid, shiftMonth } from './calendar-days';

const item = (date: string, at: string | null = null): CalendarItem => ({
  date,
  at,
  kind: 'episode',
  layer: 'watching',
  show: { id: 1, title: 'Fictional Show' },
  ep: { id: 1, s: 1, e: 1 },
  seen: false,
});

describe('calendar days', () => {
  it('keys days in Amsterdam', () => {
    // 23:30 UTC on the 12th is already the 13th in Amsterdam
    expect(dayKey(new Date('2026-12-12T23:30:00Z'))).toBe('2026-12-13');
    expect(itemDay(item('2026-12-12'))).toBe('2026-12-12');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('groups per day and always shows today', () => {
    const groups = groupByDay(
      [
        item('2026-12-14', '2026-12-14T20:00:00Z'),
        item('2026-12-10'),
        item('2026-12-14', '2026-12-14T19:00:00Z'),
      ],
      '2026-12-12',
    );
    expect(groups.map((g) => g.key)).toEqual(['2026-12-10', '2026-12-12', '2026-12-14']);
    expect(groups[0].past).toBe(true);
    expect(groups[1]).toMatchObject({ today: true, items: [] });
    expect(groups[2].items.map((i) => i.at)).toEqual([
      '2026-12-14T19:00:00Z',
      '2026-12-14T20:00:00Z',
    ]);
  });

  it('lays out a month from Monday', () => {
    const cells = monthGrid(2026, 11);
    expect(cells).toHaveLength(42);
    // 1 Dec 2026 is a Tuesday
    expect(cells[0]).toEqual({ key: '2026-11-30', day: 30, inMonth: false });
    expect(cells[1]).toEqual({ key: '2026-12-01', day: 1, inMonth: true });
    expect(shiftMonth('2026-12-12', 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth('2026-01-05', -1)).toEqual({ year: 2025, month: 11 });
  });
});
