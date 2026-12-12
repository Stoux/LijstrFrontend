/**
 * The series types, from the generated client. Local names where the series code reads better
 * with them, plus a few view-only shapes.
 */
import type {
  Calendar,
  Comment,
  EpisodeGroupRef,
  EpisodePage,
  Progress,
  SeasonPage,
  SeasonSummary,
  SeriesOp,
  ShowOverlay,
  ShowRow,
  ShowSnapshot,
  TimelineEvent,
} from '../../core/api/models';

export type {
  Answer,
  Bar,
  CalendarItem,
  CheckinResult,
  Ep,
  EpisodeBrief,
  EpisodeCell,
  EpisodeInfo,
  EpisodePerson,
  Finale,
  HeatCell,
  HeatRow,
  Layer as CalendarLayer,
  MyEpisode,
  MyRating,
  MyShow,
  Progress,
  ProfileShow,
  ProfileShowsView,
  RatingVersion,
  SeasonReview,
  SeasonStateKind,
  SeasonStateView,
  SeriesOp,
  ShowCard,
  ShowDetail,
  ShowPerson,
  ShowStatus,
  Tally,
  Tier,
  TimelineEvent,
  TitleMeta as ShowMeta,
  UpNextItem,
  UserRef,
} from '../../core/api/models';

// Networks are on their way into the spec (lead, 12 Dec); until then they're simply absent.
export type SeriesRow = ShowRow & { networks?: number[] };
export type SeriesSnapshot = Omit<ShowSnapshot, 'rows'> & {
  rows: SeriesRow[];
  networks?: Record<string, string>;
};
export type SeriesOverlay = ShowOverlay;
export type SeasonInfo = SeasonSummary;
export type SeasonDetail = SeasonPage;
export type EpisodeDetail = EpisodePage;
export type EpisodeGroup = EpisodeGroupRef;
export type CalendarView = Calendar;
export type ShowComment = Comment;
export type TimelineKind = TimelineEvent['kind'];

/** The progress fields a list op carries too: enough for the progress text and gating. */
export type ProgressFields = Pick<Progress, 'text' | 'pct' | 'tier' | 'status' | 'seen'>;

/** 0 none, 1 explicit, 2 calculated, 3 tentative (< 40 % numbered), 4 thumbs (colour only). */
export type ScoreKind = number;

/** The progress part of a list op. */
export function opProgress(op: SeriesOp): ProgressFields {
  return { text: op.t ?? null, pct: op.pct, tier: op.tier, status: op.st ?? null, seen: op.seen };
}
