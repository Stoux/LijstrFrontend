import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import type { FilmRow, FilmSnapshot } from '../../core/api/models';
import { hydrateFilms } from '../data/film-records';
import { FilmStore } from '../data/film-store';
import { FilmListState } from './film-list-state';

const member = (id: number, displayName: string) => ({
  id,
  username: displayName.toLowerCase(),
  displayName,
  initials: displayName[0],
});

const row = (
  id: number,
  title: string,
  year: number,
  ops: FilmRow['ops'],
  extra: Partial<FilmRow> = {},
): FilmRow => ({
  id,
  title,
  year,
  genres: [],
  providers: [],
  people: [],
  addedAt: '2026-01-01T10:00:00Z',
  // like the server: the newest day of add, answers and comments
  activity: [...ops.map((o) => o.d ?? ''), '2026-01-01'].sort().at(-1) ?? '2026-01-01',
  groupN: 0,
  comments: 0,
  ops,
  ...extra,
});

const snapshot: FilmSnapshot = {
  groupId: 1,
  version: 'v',
  // the viewer is 1
  members: [member(1, 'Vera'), member(2, 'Anna'), member(3, 'Bert')],
  people: {},
  genres: {},
  providers: {},
  rows: [
    row(1, 'Bravo', 1999, [{ u: 2, a: 'yes', s: 6, d: '2026-11-01' }], { genres: [18] }),
    row(2, 'Alpha', 2010, [
      { u: 1, a: 'yes', s: 8, d: '2026-12-10' },
      { u: 2, a: 'yes', s: 9, r: true },
    ]),
    row(3, 'Charlie', 1985, [{ u: 3, a: 'yes', s: 4, d: '2026-12-01' }], { comments: 2 }),
    row(4, 'The Delta', 2020, []),
  ],
};

function setup() {
  const hydrated = hydrateFilms(snapshot, 1);
  const store = {
    records: signal(hydrated.records),
    members: signal(hydrated.members),
    viewerSlot: signal(hydrated.viewerSlot),
    epoch: signal(1),
    pins: signal<number[]>([2, 3]),
    slot: (id: number) => hydrated.slotOf.get(id) ?? -1,
  };
  TestBed.configureTestingModule({ providers: [{ provide: FilmStore, useValue: store }] });
  const state = TestBed.inject(FilmListState);
  const titles = () => state.sorted().map((i) => store.records()[i].title);
  return { state, store, titles };
}

describe('film list state', () => {
  it('orders by the server’s activity day, then added, then id', () => {
    const { titles } = setup();
    expect(titles()).toEqual(['Alpha', 'Charlie', 'Bravo', 'The Delta']);
  });

  it('sorts by title without articles, and reverses', () => {
    const { state, titles } = setup();
    state.sort.set('title');
    expect(titles()).toEqual(['Alpha', 'Bravo', 'Charlie', 'The Delta']);
    state.direction.set(-1);
    expect(titles()).toEqual(['The Delta', 'Charlie', 'Bravo', 'Alpha']);
  });

  it('keeps missing values last in score sorts, either direction', () => {
    const { state, titles } = setup();
    state.sort.set('u:2');
    expect(titles()).toEqual(['Alpha', 'Bravo', 'The Delta', 'Charlie']);
    state.direction.set(-1);
    expect(titles().slice(0, 2)).toEqual(['Bravo', 'Alpha']);
  });

  it('filters by seen, search, genre, decade and discussion', () => {
    const { state, titles } = setup();
    state.seen.set('seen');
    expect(titles()).toEqual(['Alpha']);
    state.seen.set('unseen');
    expect(titles()).not.toContain('Alpha');
    state.seen.set('all');

    state.query.set('del');
    expect(titles()).toEqual(['The Delta']);
    state.query.set('');

    state.setFilter('genre', 18);
    expect(titles()).toEqual(['Bravo']);
    state.clearFilters();
    state.setFilter('decade', 1980);
    expect(titles()).toEqual(['Charlie']);
    state.clearFilters();
    state.setFilter('withDiscussion', true);
    expect(titles()).toEqual(['Charlie']);
    expect(state.activeFilters()).toBe(1);
  });

  it('keeps the order when your own write patches a row', () => {
    const { state, store, titles } = setup();
    state.sort.set('mine');
    const before = titles();
    const records = store.records().slice();
    const delta = records.findIndex((r) => r.title === 'The Delta');
    const patched = { ...records[delta], s: Uint8Array.from([95, 0, 0]) };
    records[delta] = patched;
    store.records.set(records);
    expect(titles()).toEqual(before);

    store.epoch.update((e) => e + 1);
    expect(titles()[0]).toBe('The Delta');
  });

  it('shows you first, then your pins, and averages your reviewers only', () => {
    const { state, store } = setup();
    expect(state.slots()).toEqual([0, 1, 2]);
    const alpha = store.records().find((r) => r.title === 'Alpha');
    expect(state.reviewersAverage(alpha!)).toBe(9);
  });

  it('builds jump buckets per sort', () => {
    const { state } = setup();
    state.sort.set('title');
    expect(state.jumpMap().map((b) => b.key)).toEqual(['A', 'B', 'C', 'D']);
    state.sort.set('year');
    expect(state.jumpMap().map((b) => b.key)).toEqual(['y2020', 'y2010', 'y1990', 'y1980']);
  });
});
