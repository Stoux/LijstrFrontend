import type { UserRef } from '../../core/api/models';

// Hand-typed from data's contract (`.audit/goals/m6-stats-yir.md`, 12 Dec) until the stats
// endpoints are in the OpenAPI spec; then these become the generated models.

export type StatsPeriod = '12m' | 'year' | 'all';
export type StatsType = 'all' | 'movie' | 'show';

export interface TitleCard {
  id: number;
  kind: 'movie' | 'show';
  title: string;
  subtitle?: string | null;
  poster?: string | null;
  year?: number | null;
}

export interface StatsKpis {
  minutes: number;
  films: number;
  filmsScored: number;
  rewatches: number;
  shows: number;
  showsFinished: number;
  episodes: number;
  avg?: number | null;
  scored: number;
}

export interface StatsBucket {
  /** "2026-03", or "2024" under `all` */
  key: string;
  films: number;
  filmMinutes: number;
  episodes: number;
  episodeMinutes: number;
}

export interface StatsRecords {
  streak?: { days: number; from: string; to: string } | null;
  binge?: { show: TitleCard; n: number; date: string } | null;
  rewatched?: { title: TitleCard; n: number } | null;
  strictest?: { title: TitleCard; score: number } | null;
  finished: number;
  stopped: number;
}

export interface StatsWhere {
  kind: string;
  connection?: { id: number; name: string; ownerId: number } | null;
  n: number;
  pct: number;
}

export interface PersonalStats {
  period: StatsPeriod;
  type: StatsType;
  from?: string | null;
  to: string;
  kpis: StatsKpis;
  buckets: StatsBucket[];
  scoring: { avg?: number | null; n: number; dist: number[] };
  genres: { id: number; name: string; n: number; avg: number }[];
  records: StatsRecords;
  where: StatsWhere[];
  vsImdb: { title: TitleCard; me: number; imdb: number; diff: number }[];
  compare: { user: UserRef; pct?: number | null; n: number }[];
}

export interface GroupStats {
  members: { user: UserRef; avg?: number | null; n: number }[];
  overlap: { users: UserRef[]; pct: (number | null)[][] };
  watchers: { user: UserRef; episodes: number }[];
  divisive: {
    title: TitleCard;
    scores: { userId: number; score: number }[];
    min: number;
    max: number;
    avg: number;
  }[];
  consensus: { title: TitleCard; avg: number; spread: number; n: number }[];
  vsImdb: { title: TitleCard; avg: number; imdb: number; diff: number }[];
}

export type YirState = 'locked' | 'live' | 'frozen';

export interface YirYears {
  years: { year: number; state: YirState }[];
}

interface Who {
  user: UserRef;
  score: number;
}

/** Personal cards, by `key`; a card without data isn't sent. */
export type YirMeCard =
  | {
      key: 'totals';
      minutes?: number | null;
      films: number;
      episodes: number;
      scores: number;
      reviews: number;
    }
  | { key: 'number1'; title: TitleCard; score: number; alsoTop?: Who | null }
  | { key: 'letdown'; title: TitleCard; score: number; imdb?: number | null }
  | {
      key: 'showOfYear';
      show: TitleCard;
      episodes: number;
      progress?: string | null;
      score?: number | null;
      seasons: number;
      total: number;
    }
  | {
      key: 'seriesNumbers';
      finished: number;
      started: number;
      stopped: number;
      episodes: number;
      finishedShows: TitleCard[];
      stoppedShows: TitleCard[];
    }
  | {
      key: 'twin';
      best: { user: UserRef; pct: number; n: number };
      worst?: { user: UserRef; pct: number; n: number } | null;
    }
  | { key: 'clash'; title: TitleCard; me: number; others: number; n: number }
  | {
      key: 'records';
      streak?: { days: number; month: number } | null;
      busiest?: { month: number; films: number } | null;
      perMonth: number[];
    }
  | {
      key: 'taste';
      genres: { id: number; name: string; pct: number }[];
      oldest?: { title: TitleCard; year: number } | null;
    };

export interface YirAward {
  user: UserRef;
  value: number;
}

export type YirGroupCard =
  | {
      key: 'groupTotals';
      minutes?: number | null;
      titles: number;
      watches: number;
      members: UserRef[];
    }
  | { key: 'groupFavourite'; title: TitleCard; avg: number; n: number }
  | { key: 'groupDivisive'; title: TitleCard; low: Who; high: Who }
  | {
      key: 'awards';
      strictest?: YirAward | null;
      kindest?: YirAward | null;
      mostFilms?: YirAward | null;
      binger?: YirAward | null;
      mostReviews?: YirAward | null;
    };

export interface YirYear {
  year: number;
  state: YirState;
  oldLijstr: boolean;
  soFar?: { films: number; episodes: number; minutes: number } | null;
  cards: YirMeCard[];
  group?: { id: number; name: string; cards: YirGroupCard[] } | null;
}
