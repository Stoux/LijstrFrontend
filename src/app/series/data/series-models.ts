/**
 * The M4 series contract (goals/m4-series.md, "Contract (backend, 12 Dec)"), typed by hand until
 * the backend's spec has the endpoints; then these become re-exports of the generated models.
 */

export type Answer = 'none' | 'yes' | 'no' | 'unsure';

export interface UserRef {
  id: number;
  username: string;
  displayName: string;
  initials: string;
  avatarUrl?: string | null;
}

/** An episode in the show's effective order (aired, or the admin-picked episode group). */
export interface Ep {
  id: number;
  s: number;
  e: number;
}

export type Tier = 'none' | 'started' | 'pct' | 'done' | 'partial';
export type ShowStatus = 'watching' | 'stopped' | 'archived' | 'finished' | 'asked';

export interface Progress {
  /** "S2E5", "38%", "✓", "losse afl." or "?", with "~" / " + ?"; null = not started. */
  text: string | null;
  /** 0-100 */
  pct: number;
  tier: Tier;
  status: ShowStatus | null;
  /** You set the status yourself (stopped is only ever set by the person). */
  statusSet: boolean;
  seen: number;
  aired: number;
  last?: Ep | null;
  next?: Ep | null;
  lastAt?: string | null;
}

/** 0 none, 1 explicit, 2 calculated, 3 tentative (< 40 % numbered), 4 thumbs (colour only). */
export type ScoreKind = 0 | 1 | 2 | 3 | 4;

/** Per main season: [seen %, score?, kind]. */
export type Bar = [seenPct: number, score: number | null, k: ScoreKind];

export interface SeriesOp {
  u: number;
  a: Answer;
  w?: boolean | null;
  /** Series score: explicit, else the mean of the season scores. */
  s?: number | null;
  /** Has a review. */
  r?: boolean | null;
  d?: string | null;
  p: Progress;
  bars: Bar[];
  /** The series score is explicit. */
  sx?: true;
}

export type ShowRunStatus = 'returning' | 'ended' | 'canceled';

export interface SeriesRow {
  id: number;
  title: string;
  subtitle?: string | null;
  year?: number | null;
  poster?: string | null;
  imdb?: number | null;
  status: ShowRunStatus;
  networks: number[];
  genres: number[];
  seasons: number;
  nextAir?: { s: number; e: number; at: string } | null;
  addedAt: string;
  addedBy?: number | null;
  groupAvg?: number | null;
  groupN: number;
  comments: number;
  ops: SeriesOp[];
}

/** `GET /groups/{g}/shows`: the group's series list, ETag-revalidated like Films. */
export interface SeriesSnapshot {
  groupId: number;
  version: string;
  members: UserRef[];
  genres: Record<string, string>;
  networks: Record<string, string>;
  rows: SeriesRow[];
}

/** `GET /groups/{g}/shows/me` */
export interface SeriesOverlay {
  version: string;
  mine: SeriesOp[];
  pins: number[];
  upNext: number;
  behind: number;
}

export interface ProviderOffer {
  id: number;
  name: string;
  logo?: string | null;
  offer: string;
}

export interface CastMember {
  personId: number;
  tmdbId: number;
  name: string;
  character?: string | null;
  profile?: string | null;
}

export interface ShowMeta {
  id: number;
  kind: string;
  title: string;
  originalTitle: string;
  subtitle?: string | null;
  year?: number | null;
  overview?: string | null;
  poster?: string | null;
  backdrop?: string | null;
  logo?: string | null;
  imdb?: number | null;
  imdbVotes?: number | null;
  tmdbId?: number | null;
  imdbId?: string | null;
  runtime?: number | null;
  genres: string[];
  cast: CastMember[];
  providers: ProviderOffer[];
  status: ShowRunStatus;
  networks: string[];
  anthology: boolean;
  /** "aired" or the name of the episode group in use. */
  order: string;
}

export interface GroupRef {
  id: number;
  slug: string;
  name: string;
}

export interface ListEntry {
  id: number;
  name: string;
}

export interface SeasonInfo {
  n: number;
  name?: string | null;
  airDate?: string | null;
  episodes: number;
  aired: number;
  poster?: string | null;
  /** Vote-weighted mean of its episodes. */
  imdb?: number | null;
}

export interface HeatCell {
  n: number;
  score?: number | null;
  k: ScoreKind;
  seenPct: number;
  review: boolean;
}

/** One heatmap row; `u: null` is the IMDb row. */
export interface HeatRow {
  u: number | null;
  cells: HeatCell[];
}

export interface RatingVersion {
  id: number;
  at: string;
  s?: number | null;
  review?: string | null;
  supersededAt?: string | null;
}

export interface ShowPerson {
  user: UserRef;
  a: Answer;
  w: boolean;
  s?: number | null;
  sx: boolean;
  review?: string | null;
  spoiler: boolean;
  progress: Progress;
  earlier: RatingVersion[];
  replies: number;
  lastReplyAt?: string | null;
}

export interface ShowTotals {
  mine?: number | null;
  groupAvg?: number | null;
  groupN: number;
  imdb?: number | null;
}

export type SeasonStateKind = 'all' | 'upto' | 'some' | 'unsure' | 'none';

export interface SeasonStateView {
  n: number;
  state: SeasonStateKind;
  upto?: number | null;
}

export interface MyRating {
  id: number;
  at: string;
  s?: number | null;
  review?: string | null;
  spoiler: boolean;
}

export interface MyShow {
  a: Answer;
  w: boolean;
  status: ShowStatus | null;
  statusSet: boolean;
  includeSpecials: boolean;
  progress: Progress;
  seasonStates: SeasonStateView[];
  rating?: MyRating | null;
  earlier: RatingVersion[];
  seasonRatings: { n: number; rating: MyRating; earlier: RatingVersion[] }[];
  run?: { id: number; startedAt: string; progress: Progress } | null;
  upNext?: Ep | null;
  /** Only on write responses. */
  undo?: string | null;
}

export interface ShowDetail {
  title: ShowMeta;
  group?: GroupRef | null;
  lists: ListEntry[];
  seasons: SeasonInfo[];
  heat: HeatRow[];
  people: ShowPerson[];
  totals: ShowTotals;
  me?: MyShow | null;
}

export interface EpisodeInfo {
  id: number;
  e: number;
  name?: string | null;
  overview?: string | null;
  airDate?: string | null;
  airAt?: string | null;
  runtime?: number | null;
  still?: string | null;
  imdb?: number | null;
  votes?: number | null;
}

export interface EpisodeCellRow {
  e: number;
  seen: boolean;
  s?: number | null;
  t?: 1 | -1 | null;
  reactions: string[];
  comment: boolean;
}

export interface EpisodeTally {
  e: number;
  up: number;
  down: number;
  avg?: number | null;
  n: number;
  split: boolean;
  top: [string, number][];
}

export interface MyEpisode {
  e: number;
  seen: boolean;
  s?: number | null;
  t?: 1 | -1 | null;
  reactions: string[];
  watchId?: number | null;
}

export interface SeasonDetail {
  season: SeasonInfo;
  episodes: EpisodeInfo[];
  cells: { u: number; rows: EpisodeCellRow[] }[];
  tally: EpisodeTally[];
  reviews: { user: UserRef; rating: MyRating; replies: number }[];
  mine: MyEpisode[];
}

export interface EpisodePerson {
  user: UserRef;
  seen: boolean;
  s?: number | null;
  t?: 1 | -1 | null;
  reactions: string[];
  comments: number;
}

/** `GET /episodes/{id}`; `episode.s` is its season in the show's effective order. */
export interface EpisodeDetail {
  episode: EpisodeInfo & { s: number };
  show: ShowCard;
  people: EpisodePerson[];
  tally: EpisodeTally;
  mine?: MyEpisode | null;
}

export interface ShowCard {
  id: number;
  title: string;
  poster?: string | null;
  backdrop?: string | null;
  year?: number | null;
}

export interface CheckinResult {
  watchId: number;
  mine: MyEpisode;
  progress: Progress;
  upNext?: Ep | null;
  /** The season just finished: its number and calculated score, for the score step. */
  finale?: { n: number; calculated?: number | null } | null;
  seriesEnd: boolean;
}

export interface EpisodeGroup {
  id: string;
  name: string;
  type: number;
  seasons: number;
  episodes: number;
}

export interface UpNextItem {
  show: ShowCard;
  ep: Ep & { name?: string | null };
  airDate?: string | null;
  run?: number | null;
  behind: number;
  lastAt?: string | null;
}

export type CalendarLayer = 'watching' | 'wish' | 'returning' | 'reviewers';

export interface CalendarItem {
  at: string;
  /** No TVmaze time: a date only. */
  allDay: boolean;
  kind: 'episode' | 'premiere' | 'film';
  layer: CalendarLayer;
  show?: ShowCard | null;
  film?: ShowCard | null;
  ep?: (Ep & { name?: string | null }) | null;
  seen?: boolean | null;
}

/** `GET /me/calendar` */
export interface CalendarView {
  items: CalendarItem[];
  /** Aired episodes of shows you watch that you haven't seen. */
  backlog: number;
}

export interface ShowComment {
  id: number;
  author: UserRef;
  bodyMd?: string | null;
  createdAt: string;
  editedAt?: string | null;
  deleted: boolean;
  parentId?: number | null;
  spoiler: boolean;
  visibility: string;
}

export type TimelineKind =
  'rating' | 'rerating' | 'watch' | 'comment' | 'added' | 'field' | 'score';

export interface TimelineEvent {
  at: string;
  kind: TimelineKind;
  user?: number | null;
  onUser?: number | null;
  s?: number | null;
  previous?: number | null;
  field?: string | null;
  from?: string | null;
  to?: string | null;
  source?: string | null;
  partial?: boolean | null;
  commentId?: number | null;
}
