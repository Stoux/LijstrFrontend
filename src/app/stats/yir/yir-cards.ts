import type { UserRef, YirResponse } from '../../core/api/models';
import type { Lang } from '../../core/i18n/i18n';
import { formatScore } from '../../shared/calc/scores';
import { formatCount, hoursOf, monthName } from '../data/stats-calc';
import { titleOf, userOf } from '../data/stats-models';

export type Translate = (key: string, params?: Record<string, unknown>) => string;

export type StoryExtra =
  | { kind: 'bars'; values: number[]; labels: string[]; hi: number }
  | { kind: 'chips'; items: string[] }
  | { kind: 'rows'; rows: { label: string; value: string; user: UserRef }[] };

export interface StoryCard {
  key: string;
  part: 'me' | 'group' | 'end';
  kicker: string;
  big: string;
  small: string;
  /** The texts without other members' names, for sharing with names off. */
  anon?: { big?: string; small?: string };
  extra?: StoryExtra;
  who?: UserRef[];
  /** A TMDB poster path for the background. */
  img?: string | null;
  bg: string;
}

/** Each card its own colour, as on the prototype. */
const BG: Record<string, string> = {
  totals: '#7a1f2b',
  number1: '#1f3b6b',
  letdown: '#5b1f1f',
  showOfYear: '#1f5b4a',
  seriesNumbers: '#1f4a5b',
  twin: '#2b2b5f',
  clash: '#6b4a1f',
  records: '#3a2a4a',
  taste: '#4a1f5b',
  groupTotals: '#7a1f2b',
  favourite: '#1f3b6b',
  divisive: '#6b4a1f',
  awards: '#2b2b5f',
  end: '#1a1a1a',
};

const first = (u: UserRef) => u.displayName.split(' ')[0];

/**
 * The story, in order: your cards, the active group's cards, an end card. The API leaves out
 * cards without data (null), so they're skipped here too.
 */
export function storyCards(
  yir: YirResponse,
  t: Translate,
  lang: Lang,
  groupName: string,
): StoryCard[] {
  const title = (id: number) => titleOf(yir, id);
  const user = (id: number) => userOf(yir, id);
  const n = (v: number) => formatCount(v, lang);
  const s = (v: number | null | undefined) => formatScore(v);
  const year = yir.year;
  const cards: StoryCard[] = [];
  const me = yir.me;

  if (me?.totals) {
    const c = me.totals;
    cards.push({
      key: 'totals',
      part: 'me',
      kicker: t('card.totals.kicker', { year }),
      big:
        c.minutes !== null && c.minutes !== undefined
          ? t('card.totals.hours', { n: n(hoursOf(c.minutes)) })
          : t('card.totals.films', { n: n(c.films) }),
      small: yir.oldLijstr
        ? t('card.totals.smallOld', { scores: n(c.scores), reviews: n(c.reviews) })
        : t('card.totals.small', {
            films: n(c.films),
            episodes: n(c.episodes),
            scores: n(c.scores),
            reviews: n(c.reviews),
          }),
      bg: BG['totals'],
    });
  }
  if (me?.number1) {
    const c = me.number1;
    const film = title(c.titleId);
    const also = c.alsoTop ? user(c.alsoTop.userId) : null;
    cards.push({
      key: 'number1',
      part: 'me',
      kicker: t('card.number1.kicker'),
      big: film.title,
      small:
        t('card.number1.small', { score: s(c.score) }) +
        ' ' +
        (also && c.alsoTop
          ? t('card.number1.also', { name: first(also), score: s(c.alsoTop.score) })
          : t('card.number1.alone')),
      anon: also ? { small: t('card.number1.anon', { score: s(c.score) }) } : undefined,
      img: film.poster,
      bg: BG['number1'],
    });
  }
  if (me?.letdown) {
    const c = me.letdown;
    const film = title(c.titleId);
    cards.push({
      key: 'letdown',
      part: 'me',
      kicker: t('card.letdown.kicker'),
      big: film.title,
      small:
        t('card.letdown.small', { score: s(c.score) }) +
        (c.imdb !== null && c.imdb !== undefined
          ? ' ' + t('card.letdown.imdb', { imdb: s(c.imdb) })
          : ''),
      img: film.poster,
      bg: BG['letdown'],
    });
  }
  if (me?.showOfYear) {
    const c = me.showOfYear;
    const show = title(c.titleId);
    cards.push({
      key: 'showOfYear',
      part: 'me',
      kicker: t('card.showOfYear.kicker'),
      big: show.title,
      small:
        (c.progress
          ? t('card.showOfYear.smallAt', { n: n(c.episodes), at: c.progress })
          : t('card.showOfYear.small', { n: n(c.episodes) })) +
        (c.score !== null && c.score !== undefined
          ? ' ' + t('card.showOfYear.score', { score: s(c.score) })
          : ''),
      extra: {
        kind: 'chips',
        items: [
          t('card.showOfYear.seasons', { n: c.seasons }),
          t('card.showOfYear.total', { n: n(c.total) }),
        ],
      },
      img: show.poster,
      bg: BG['showOfYear'],
    });
  }
  if (me?.seriesNumbers) {
    const c = me.seriesNumbers;
    cards.push({
      key: 'seriesNumbers',
      part: 'me',
      kicker: t('card.seriesNumbers.kicker'),
      big: t('card.seriesNumbers.big', { n: c.finished }),
      small: t('card.seriesNumbers.small', {
        started: c.started,
        stopped: c.stopped,
        episodes: n(c.episodes),
      }),
      extra: {
        kind: 'chips',
        items: [
          ...c.finishedShows.slice(0, 3).map((id) => title(id).title + ' ✓'),
          ...c.stoppedShows.slice(0, 2).map((id) => title(id).title + ' ✗'),
        ],
      },
      bg: BG['seriesNumbers'],
    });
  }
  if (me?.twin) {
    const c = me.twin;
    const best = user(c.best.userId);
    const worst = c.worst ? user(c.worst.userId) : null;
    cards.push({
      key: 'twin',
      part: 'me',
      kicker: t('card.twin.kicker'),
      big: t('card.twin.big', { name: first(best), pct: c.best.pct }),
      small:
        t('card.twin.small', { n: n(c.best.n) }) +
        (worst && c.worst
          ? ' ' + t('card.twin.worst', { name: first(worst), pct: c.worst.pct })
          : ''),
      anon: { big: t('card.twin.anonBig', { pct: c.best.pct }), small: t('card.twin.anonSmall') },
      who: worst ? [best, worst] : [best],
      bg: BG['twin'],
    });
  }
  if (me?.clash) {
    const c = me.clash;
    const film = title(c.titleId);
    cards.push({
      key: 'clash',
      part: 'me',
      kicker: t('card.clash.kicker'),
      big: film.title,
      small: t('card.clash.small', { me: s(c.me), others: s(c.others) }),
      img: film.poster,
      bg: BG['clash'],
    });
  }
  if (me?.records) {
    const c = me.records;
    const busiest = c.busiestMonth ?? null;
    const parts: string[] = [];
    if (c.streak) {
      const month = Number(c.streak.from.slice(5, 7));
      parts.push(t('card.records.streak', { month: monthName(month, lang, 'long') }));
    }
    if (busiest) {
      parts.push(
        t('card.records.busiest', {
          month: monthName(busiest, lang, 'long'),
          n: c.busiestFilms,
        }),
      );
    }
    cards.push({
      key: 'records',
      part: 'me',
      kicker: t('card.records.kicker'),
      big: c.streak
        ? t('card.records.days', { n: c.streak.days })
        : busiest
          ? monthName(busiest, lang, 'long')
          : t('card.records.none'),
      small: parts.join(' '),
      extra: {
        kind: 'bars',
        values: c.perMonth,
        labels: c.perMonth.map((_, i) =>
          monthName(i + 1, lang)
            .slice(0, 1)
            .toUpperCase(),
        ),
        hi: busiest ? busiest - 1 : -1,
      },
      bg: BG['records'],
    });
  }
  if (me?.taste && me.taste.genres.length) {
    const c = me.taste;
    const top = c.genres[0];
    const oldest = c.oldest ? title(c.oldest.titleId) : null;
    cards.push({
      key: 'taste',
      part: 'me',
      kicker: t('card.taste.kicker'),
      big: top.name,
      small:
        t('card.taste.small', { pct: top.pct }) +
        (oldest && c.oldest
          ? ' ' + t('card.taste.oldest', { title: oldest.title, year: c.oldest.year })
          : ''),
      extra: { kind: 'chips', items: c.genres.map((g) => `${g.name} ${g.pct}%`) },
      bg: BG['taste'],
    });
  }

  const g = yir.group?.cards;
  const name = yir.group?.name ?? groupName;
  if (g?.totals) {
    const c = g.totals;
    cards.push({
      key: 'groupTotals',
      part: 'group',
      kicker: t('card.groupTotals.kicker', { group: name, year }),
      big:
        c.minutes !== null && c.minutes !== undefined
          ? t('card.totals.hours', { n: n(hoursOf(c.minutes)) })
          : t('card.groupTotals.titles', { n: n(c.titles) }),
      small: t('card.groupTotals.small', { titles: n(c.titles), watches: n(c.watches) }),
      who: c.memberIds.slice(0, 6).map(user),
      bg: BG['groupTotals'],
    });
  }
  if (g?.favourite) {
    const c = g.favourite;
    const film = title(c.titleId);
    cards.push({
      key: 'favourite',
      part: 'group',
      kicker: t('card.favourite.kicker'),
      big: film.title,
      small: t('card.favourite.small', { avg: s(c.avg), n: c.n }),
      img: film.poster,
      bg: BG['favourite'],
    });
  }
  if (g?.divisive) {
    const c = g.divisive;
    const film = title(c.titleId);
    const high = user(c.high.userId);
    const low = user(c.low.userId);
    cards.push({
      key: 'divisive',
      part: 'group',
      kicker: t('card.divisive.kicker'),
      big: film.title,
      small: t('card.divisive.small', {
        high: first(high),
        hs: s(c.high.score),
        low: first(low),
        ls: s(c.low.score),
      }),
      anon: { small: t('card.divisive.anon', { hs: s(c.high.score), ls: s(c.low.score) }) },
      who: [high, low],
      img: film.poster,
      bg: BG['divisive'],
    });
  }
  if (g?.awards) {
    const a = g.awards;
    const rows: { label: string; value: string; user: UserRef }[] = [];
    const add = (
      key: string,
      v: { userId: number; value: number } | null | undefined,
      score: boolean,
    ) => {
      if (v) {
        const u = user(v.userId);
        rows.push({
          label: t('card.awards.' + key),
          value: `${first(u)} · ${score ? s(v.value) : n(v.value)}`,
          user: u,
        });
      }
    };
    add('strictest', a.strictest, true);
    add('kindest', a.kindest, true);
    add('mostFilms', a.mostFilms, false);
    add('binger', a.binger, false);
    add('mostReviews', a.mostReviews, false);
    if (rows.length) {
      cards.push({
        key: 'awards',
        part: 'group',
        kicker: t('card.awards.kicker'),
        big: t('card.awards.big'),
        small: '',
        anon: { small: rows.map((r) => r.label).join(', ') },
        extra: { kind: 'rows', rows },
        bg: BG['awards'],
      });
    }
  }

  cards.push({
    key: 'end',
    part: 'end',
    kicker: t('card.end.kicker', { year }),
    big: t('card.end.big'),
    small: yir.state === 'live' ? t('card.end.live', { next: year + 1 }) : t('card.end.past'),
    bg: BG['end'],
  });
  return cards;
}
