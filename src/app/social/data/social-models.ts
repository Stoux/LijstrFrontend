import type {
  Channels,
  CompareDuo,
  CompareRow,
  CompareTip,
  CompareView,
  Comment,
  DigestPreview,
  Ep,
  FeedBundle,
  FeedItem as GeneratedFeedItem,
  FeedPage,
  FeedSummary,
  InboxEntry,
  InboxPage as GeneratedInboxPage,
  Levels,
  Match,
  NotificationSettings as GeneratedNotificationSettings,
  Reaction,
  SpoilerMatrix as GeneratedSpoilerMatrix,
  TitleCard,
  UserRef,
} from '../../core/api/models';

// The M5 contract as generated, plus the unions and constants the screens need.

export type {
  Channels,
  CompareDuo,
  CompareRow,
  CompareTip,
  CompareView,
  DigestPreview,
  FeedBundle,
  FeedPage,
  FeedSummary,
  Levels,
  Match,
  Reaction,
  UserRef,
};

export type SocialCard = TitleCard;
export type EpRef = Ep;
export type ThreadComment = Comment;

/** The fixed reaction row; free picks come after these, by count. */
export const REACTIONS = ['🔥', '😂', '😭', '🤯', '😱', '😴'] as const;

export type FeedKind =
  | 'rating'
  | 'review'
  | 'season_rating'
  | 'episodes'
  | 'show_started'
  | 'show_finished'
  | 'show_stopped'
  | 'rewatch'
  | 'comment'
  | 'episode_comment'
  | 'reply'
  | 'wish'
  | 'group_title_added'
  | 'list_item_added'
  | 'member_joined';

export type FeedItem = GeneratedFeedItem;

export const FEED_TYPES = [
  'ratings',
  'reviews',
  'watching',
  'episodes',
  'comments',
  'wish',
  'added',
  'lists',
  'members',
] as const;
export type FeedType = (typeof FEED_TYPES)[number];

export const INBOX_SECTIONS = [
  'all',
  'playback',
  'with',
  'yours',
  'reminders',
  'episodes',
  'group',
] as const;
export type InboxSection = (typeof INBOX_SECTIONS)[number];

export type InboxKind = InboxEntry['kind'];

/**
 * `ref` per kind (m5-social.md "As built"): reply / mention `{commentId, onUserId?,
 * episodeId?}`, reaction `{target, targetId, emoji}`, watched_with `{suggestionId}`, group_*
 * `{groupId}`, new_episode / new_season / reminder_* `{episodeId?, season?}`, behind `{open,
 * titleIds}`, yir_ready `{year}`.
 */
export interface InboxRef {
  commentId?: number | null;
  /** Reply / mention: the comment as it reads now; null once deleted or hidden. */
  bodyMd?: string | null;
  /** Reply / mention: what it answers (your comment, else your review); null when gone. */
  answeredMd?: string | null;
  onUserId?: number | null;
  episodeId?: number | null;
  target?: 'rating' | 'comment' | string | null;
  targetId?: number | null;
  emoji?: string | null;
  suggestionId?: number | null;
  /** watched_with: their watch, as precise as they logged it. */
  at?: string | null;
  precision?: 'exact' | 'day' | 'month' | 'year' | 'none' | string | null;
  whereKind?: string | null;
  reason?: 'watched_with' | 'playback' | 'movie_night' | string | null;
  groupId?: number | null;
  season?: number | null;
  open?: number | null;
  titleIds?: number[] | null;
  year?: number | null;
}

export type InboxItem = Omit<InboxEntry, 'ref'> & { ref: InboxRef };

export type InboxPage = Omit<GeneratedInboxPage, 'items'> & { items: InboxItem[] };

export const TRIGGERS = [
  'reply',
  'reaction',
  'mention',
  'watched_with',
  'new_episode',
  'new_season',
  'reminder',
  'behind',
  'playback',
  'group_activity',
  'yir',
] as const;
export type Trigger = (typeof TRIGGERS)[number];
export type Channel = keyof Channels;
export const CHANNELS: Channel[] = ['inbox', 'digest', 'push'];

export type DigestInterval = 'weekly' | 'fortnightly' | 'monthly' | 'off';

export type NotificationSettings = GeneratedNotificationSettings;

export type SpoilerPreset = 'strict' | 'normal' | 'none' | 'custom';
export type SpoilerThing = keyof GeneratedSpoilerMatrix;
export type SpoilerLevel = keyof Levels;
export const SPOILER_THINGS: SpoilerThing[] = [
  'stills',
  'titles',
  'plots',
  'comments',
  'reactions',
  'ratings',
];
export const SPOILER_LEVELS: SpoilerLevel[] = ['show', 'season', 'episode'];
export type SpoilerMatrix = GeneratedSpoilerMatrix;

export interface SpoilerSettings {
  preset: SpoilerPreset;
  matrix: SpoilerMatrix;
}
