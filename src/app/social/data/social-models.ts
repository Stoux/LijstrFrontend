import type { Comment, UserRef } from '../../core/api/models';

// The M5 contract (.audit/goals/m5-social.md, "Contract (backend, 12 Dec)"), typed by hand until
// backend's spec lands; then these become aliases of the generated models.

export type { UserRef };

/** `Card` in the contract: a film or a series, `kind` decides the link. */
export interface SocialCard {
  id: number;
  kind: 'movie' | 'show';
  title: string;
  subtitle?: string | null;
  poster?: string | null;
}

export interface Reaction {
  emoji: string;
  count: number;
  mine: boolean;
}

/** The fixed reaction row; free picks come after these, by count. */
export const REACTIONS = ['🔥', '😂', '😭', '🤯', '😱', '😴'] as const;

/** A thread comment with the M5 additions. */
export type ThreadComment = Comment & {
  hidden?: boolean;
  reactions?: Reaction[];
  mentions?: UserRef[];
};

export interface EpRef {
  id: number;
  s: number;
  e: number;
}

export type FeedKind =
  | 'rating'
  | 'review'
  | 'season_rating'
  | 'episodes'
  | 'show_started'
  | 'show_finished'
  | 'show_stopped'
  | 'comment'
  | 'episode_comment'
  | 'reply'
  | 'wish'
  | 'group_title_added'
  | 'list_item_added'
  | 'member_joined';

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

export interface FeedItem {
  id: number;
  kind: FeedKind;
  at: string;
  actor: UserRef;
  title?: SocialCard | null;
  season?: number | null;
  episode?: EpRef | null;
  rating?: {
    id: number;
    s?: number | null;
    review?: string | null;
    spoiler: boolean;
    prev?: number | null;
  } | null;
  comment?: { id: number; bodyMd: string; spoiler: boolean; parentId?: number | null } | null;
  list?: { id: number; name: string } | null;
  reason?: string | null;
  /** Beyond your progress: "Toch lezen". */
  gated: boolean;
  reactions: Reaction[];
  replies: number;
  bundle?: {
    count: number;
    actors: UserRef[];
    from?: EpRef | null;
    to?: EpRef | null;
    children: FeedItem[];
  } | null;
}

export interface FeedPage {
  items: FeedItem[];
  next?: string | null;
}

export interface FeedSummary {
  counts: Partial<Record<FeedType, number>>;
  week: { ratings: number; episodes: number; comments: number; busiest?: UserRef | null };
  watching: { show: SocialCard; people: UserRef[] }[];
  mostReactions: FeedItem[];
}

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

export type InboxKind =
  | 'reply'
  | 'reaction'
  | 'mention'
  | 'watched_with'
  | 'playback'
  | 'new_episode'
  | 'new_season'
  | 'reminder_quiet'
  | 'reminder_season'
  | 'behind'
  | 'group_member'
  | 'group_title_added'
  | 'yir_ready';

/**
 * `ref` is "kind specific" in the contract; these are the fields the screens read. Guessed until
 * the spec lands: the comment or rating it's about, the text, your own text, the emoji.
 */
export interface InboxRef {
  commentId?: number | null;
  ratingId?: number | null;
  /** Their reply / mention text. */
  bodyMd?: string | null;
  /** Yours they answered or reacted to. */
  mineText?: string | null;
  emoji?: string | null;
  /** Whose entry the thread is on (reply inline). */
  onUser?: number | null;
  season?: number | null;
  /** watched_with: the seen suggestion. */
  suggestionId?: number | null;
  watchedAt?: string | null;
  /** behind: open count. */
  open?: number | null;
  group?: string | null;
}

export interface InboxItem {
  id: number;
  kind: InboxKind;
  section: Exclude<InboxSection, 'all'>;
  at: string;
  read: boolean;
  done: boolean;
  /** Newest first (a bundle). */
  actors: UserRef[];
  more: number;
  title?: SocialCard | null;
  episode?: EpRef | null;
  ref: InboxRef;
}

export interface InboxPage {
  counts: Partial<Record<InboxSection, number>>;
  items: InboxItem[];
  next?: string | null;
}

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
export type Channel = 'inbox' | 'digest' | 'push';
export const CHANNELS: Channel[] = ['inbox', 'digest', 'push'];

export type DigestInterval = 'weekly' | 'fortnightly' | 'monthly' | 'off';

export interface NotificationSettings {
  matrix: Record<Trigger, Record<Channel, boolean>>;
  digest: { interval: DigestInterval; day: number };
}

export type SpoilerPreset = 'strict' | 'normal' | 'none' | 'custom';
export type SpoilerThing = 'stills' | 'titles' | 'plots' | 'comments' | 'reactions' | 'ratings';
export type SpoilerLevel = 'show' | 'season' | 'episode';
export const SPOILER_THINGS: SpoilerThing[] = [
  'stills',
  'titles',
  'plots',
  'comments',
  'reactions',
  'ratings',
];
export const SPOILER_LEVELS: SpoilerLevel[] = ['show', 'season', 'episode'];
export type SpoilerMatrix = Record<SpoilerThing, Record<SpoilerLevel, boolean>>;

export interface SpoilerSettings {
  preset: SpoilerPreset;
  matrix: SpoilerMatrix;
}

export interface CompareRow {
  user: UserRef;
  match?: number | null;
  n: number;
  filled: number;
}

export interface CompareTitle {
  title: SocialCard;
  you?: number | null;
  them: number;
}

export interface CompareView {
  user: UserRef;
  match?: { pct: number; n: number } | null;
  behind: boolean;
  milder: { delta: number; n: number };
  fights: CompareTitle[];
  bothFans: CompareTitle[];
  tips: CompareTitle[];
}

export interface PushSubscriptionBody {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** `badge` on `/me/stream`. */
export interface BadgeEvent {
  inbox: number;
  sections: Partial<Record<InboxSection, number>>;
}
