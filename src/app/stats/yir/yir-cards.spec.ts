import type { TitleCard, UserRef, YirResponse } from '../../core/api/models';
import { storyCards } from './yir-cards';

const user = (id: number, displayName: string): UserRef => ({
  id,
  username: displayName.toLowerCase(),
  displayName,
  initials: displayName[0],
});
const title = (id: number, name: string, kind: 'MOVIE' | 'SHOW' = 'MOVIE'): TitleCard => ({
  id,
  kind,
  title: name,
  poster: '/p' + id + '.jpg',
});

// fictional people and titles
const users = { 1: user(1, 'Sam Jansen'), 2: user(2, 'Noor Visser'), 3: user(3, 'Ties Mol') };
const titles = {
  10: title(10, 'Paper Kites'),
  11: title(11, 'Low Tide'),
  12: title(12, 'River Run', 'SHOW'),
  13: title(13, 'Old Pier'),
};

/** Keys become text: "key|param=value,…", so each card's wording is visible in the test. */
const t = (key: string, params: Record<string, unknown> = {}) =>
  [key, ...Object.entries(params).map(([k, v]) => `${k}=${String(v)}`)].join('|');

const full: YirResponse = {
  year: 2026,
  state: 'live',
  oldLijstr: false,
  titles,
  users,
  me: {
    totals: { minutes: 600, films: 4, episodes: 10, scores: 5, reviews: 1 },
    number1: { titleId: 10, score: 9.3, alsoTop: { userId: 2, score: 8.8 } },
    letdown: { titleId: 11, score: 3.6, imdb: null },
    showOfYear: { titleId: 12, episodes: 10, progress: null, score: null, seasons: 2, total: 16 },
    seriesNumbers: null,
    twin: { best: { userId: 2, pct: 79, n: 60 }, worst: null },
    clash: null,
    records: {
      streak: { days: 5, from: '2026-03-02', to: '2026-03-06' },
      busiestMonth: 10,
      busiestFilms: 3,
      perMonth: [0, 0, 1, 0, 0, 0, 0, 0, 0, 3, 0, 0],
    },
    taste: { genres: [{ id: 18, name: 'Drama', pct: 50 }], oldest: { titleId: 13, year: 1950 } },
  },
  group: {
    id: 1,
    name: 'Filmclub',
    cards: {
      totals: { minutes: null, titles: 40, watches: 90, memberIds: [1, 2, 3] },
      favourite: null,
      divisive: { titleId: 11, low: { userId: 3, score: 2.0 }, high: { userId: 2, score: 9.0 } },
      awards: { strictest: { userId: 3, value: 6.1 }, mostFilms: { userId: 1, value: 1200 } },
    },
  },
};

describe('storyCards', () => {
  const cards = storyCards(full, t, 'nl', 'fallback');
  const card = (key: string) => cards.find((c) => c.key === key);

  it('keeps story order and skips cards without data', () => {
    expect(cards.map((c) => c.key)).toEqual([
      'totals',
      'number1',
      'letdown',
      'showOfYear',
      'twin',
      'records',
      'taste',
      'groupTotals',
      'divisive',
      'awards',
      'end',
    ]);
    expect(cards.map((c) => c.part)).toEqual([
      ...Array(7).fill('me'),
      ...Array(3).fill('group'),
      'end',
    ]);
  });

  it('words your cards', () => {
    expect(card('totals')?.big).toBe('card.totals.hours|n=10');
    expect(card('number1')).toMatchObject({
      big: 'Paper Kites',
      small: 'card.number1.small|score=9.3 card.number1.also|name=Noor|score=8.8',
      anon: { small: 'card.number1.anon|score=9.3' },
      img: '/p10.jpg',
    });
    // no IMDb score, no IMDb sentence
    expect(card('letdown')?.small).toBe('card.letdown.small|score=3.6');
    expect(card('showOfYear')?.extra).toEqual({
      kind: 'chips',
      items: ['card.showOfYear.seasons|n=2', 'card.showOfYear.total|n=16'],
    });
    expect(card('twin')).toMatchObject({
      big: 'card.twin.big|name=Noor|pct=79',
      anon: { big: 'card.twin.anonBig|pct=79' },
    });
    expect(card('twin')?.who?.map((u) => u.id)).toEqual([2]);
  });

  it('marks the busiest month in the records bars', () => {
    const records = card('records');
    expect(records?.big).toBe('card.records.days|n=5');
    expect(records?.small).toBe(
      'card.records.streak|month=maart card.records.busiest|month=oktober|n=3',
    );
    expect(records?.extra).toMatchObject({ kind: 'bars', hi: 9 });
    expect(card('taste')?.small).toBe(
      'card.taste.small|pct=50 card.taste.oldest|title=Old Pier|year=1950',
    );
  });

  it('words the group cards, with an anonymous version', () => {
    expect(card('groupTotals')).toMatchObject({
      kicker: 'card.groupTotals.kicker|group=Filmclub|year=2026',
      big: 'card.groupTotals.titles|n=40',
    });
    expect(card('divisive')?.anon?.small).toBe('card.divisive.anon|hs=9.0|ls=2.0');
    const awards = card('awards');
    expect(awards?.extra).toEqual({
      kind: 'rows',
      rows: [
        { label: 'card.awards.strictest', value: 'Ties · 6.1', user: users[3] },
        { label: 'card.awards.mostFilms', value: 'Sam · 1.200', user: users[1] },
      ],
    });
  });

  it('an old-Lijstr year: films instead of hours, and a past end card', () => {
    const old = storyCards(
      {
        ...full,
        year: 2019,
        state: 'frozen',
        oldLijstr: true,
        me: { totals: { minutes: null, films: 86, episodes: 0, scores: 86, reviews: 4 } },
        group: null,
      },
      t,
      'nl',
      'Filmclub',
    );
    expect(old.map((c) => c.key)).toEqual(['totals', 'end']);
    expect(old[0]).toMatchObject({
      big: 'card.totals.films|n=86',
      small: 'card.totals.smallOld|scores=86|reviews=4',
    });
    expect(old[1].small).toBe('card.end.past');
    expect(cards.at(-1)?.small).toBe('card.end.live|next=2027');
  });

  it('falls back on missing titles and people instead of breaking', () => {
    const odd = storyCards(
      { ...full, me: { number1: { titleId: 99, score: 7, alsoTop: null } }, group: null },
      t,
      'nl',
      '',
    );
    expect(odd[0]).toMatchObject({
      big: '?',
      small: 'card.number1.small|score=7.0 card.number1.alone',
    });
    expect(odd[0].anon).toBeUndefined();
  });
});
