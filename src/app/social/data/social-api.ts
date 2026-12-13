import { Injectable, inject } from '@angular/core';
import { Api } from '../../core/api/api';
import { confirmSeenSuggestion } from '../../core/api/fn/me/confirm-seen-suggestion';
import { digestPreview } from '../../core/api/fn/me/digest-preview';
import { dismissSeenSuggestion } from '../../core/api/fn/me/dismiss-seen-suggestion';
import { doneInboxItem } from '../../core/api/fn/me/done-inbox-item';
import { myInbox } from '../../core/api/fn/me/my-inbox';
import { myNotifications } from '../../core/api/fn/me/my-notifications';
import { mySpoilers } from '../../core/api/fn/me/my-spoilers';
import { pushKey } from '../../core/api/fn/me/push-key';
import { readInbox } from '../../core/api/fn/me/read-inbox';
import { subscribePush } from '../../core/api/fn/me/subscribe-push';
import { unsubscribePush } from '../../core/api/fn/me/unsubscribe-push';
import { updateMyNotifications } from '../../core/api/fn/me/update-my-notifications';
import { updateMySpoilers } from '../../core/api/fn/me/update-my-spoilers';
import { comparePeople } from '../../core/api/fn/social/compare-people';
import { compareWith } from '../../core/api/fn/social/compare-with';
import { feed } from '../../core/api/fn/social/feed';
import { feedSummary } from '../../core/api/fn/social/feed-summary';
import { hideComment } from '../../core/api/fn/titles/hide-comment';
import { reactOnComment } from '../../core/api/fn/titles/react-on-comment';
import { reactOnRating } from '../../core/api/fn/titles/react-on-rating';
import { unhideComment } from '../../core/api/fn/titles/unhide-comment';
import { unreactOnComment } from '../../core/api/fn/titles/unreact-on-comment';
import { unreactOnRating } from '../../core/api/fn/titles/unreact-on-rating';
import type { NewPushSubscription, SpoilerUpdate } from '../../core/api/models';
import { apiContext } from '../../core/http/api-context';
import { Preload } from '../../core/preload';
import type {
  FeedType,
  InboxPage,
  InboxSection,
  NotificationSettings,
  Reaction,
  SpoilerSettings,
} from './social-models';

interface FeedQuery {
  group: string;
  before?: string | null;
  types?: FeedType[];
  pinned?: boolean;
}

/** The M5 endpoints over the generated client. */
@Injectable({ providedIn: 'root' })
export class SocialApi {
  private readonly api = inject(Api);
  private readonly preload = inject(Preload);

  // pages' first calls: taken from their route when it started them (core/preload.ts)

  /** `pinned`: only the reviewers you pinned. */
  feed(query: FeedQuery) {
    return this.preload.take(...this.feedCall(query));
  }

  /** The call [feed] makes, for a route to start. */
  feedCall(query: FeedQuery) {
    return [
      feed,
      {
        group: query.group,
        before: query.before ?? undefined,
        types: query.types,
        reviewers: query.pinned ? ('pins' as const) : undefined,
        limit: 40,
      },
    ] as const;
  }

  feedSummary(group: string) {
    return this.preload.take(feedSummary, { group });
  }

  inbox(section: InboxSection, before?: string | null) {
    return this.preload.take(...this.inboxCall(section, before)) as Promise<InboxPage>;
  }

  inboxCall(section: InboxSection, before?: string | null) {
    return [myInbox, { section, before: before ?? undefined }] as const;
  }

  /** None = everything. */
  markRead(ids?: number[]) {
    return this.api.invoke(readInbox, { body: ids ? { ids } : {} });
  }

  markDone(id: number) {
    return this.api.invoke(doneInboxItem, { id });
  }

  confirmSeen(suggestionId: number) {
    return this.api.invoke(confirmSeenSuggestion, { id: suggestionId });
  }

  dismissSeen(suggestionId: number) {
    return this.api.invoke(dismissSeenSuggestion, { id: suggestionId });
  }

  /** On a rating (review, season review) or a comment. */
  react(
    target: 'ratings' | 'comments',
    id: number,
    emoji: string,
    on: boolean,
  ): Promise<Reaction[]> {
    const params = { id, emoji };
    if (target === 'ratings') {
      return this.api.invoke(on ? reactOnRating : unreactOnRating, params);
    }
    return this.api.invoke(on ? reactOnComment : unreactOnComment, params);
  }

  /** Admin: hide a comment for everyone else (or show it again). */
  hideComment(id: number, hide: boolean) {
    return this.api.invoke(hide ? hideComment : unhideComment, { id });
  }

  notifications() {
    return this.preload.take(...this.notificationsCall());
  }

  notificationsCall() {
    return [myNotifications, {}] as const;
  }

  saveNotifications(body: NotificationSettings) {
    return this.api.invoke(updateMyNotifications, { body });
  }

  spoilers() {
    return this.api.invoke(mySpoilers, {}, apiContext({ quiet: true })) as Promise<SpoilerSettings>;
  }

  /** A preset by name; custom sends the matrix (the server makes that "custom"). */
  saveSpoilers(settings: SpoilerSettings) {
    const body: SpoilerUpdate =
      settings.preset === 'custom' ? { matrix: settings.matrix } : { preset: settings.preset };
    return this.api.invoke(updateMySpoilers, { body }) as Promise<SpoilerSettings>;
  }

  digestPreview() {
    return this.api.invoke(digestPreview);
  }

  pushKey() {
    return this.api.invoke(pushKey, {}, apiContext({ quiet: true }));
  }

  subscribePush(body: NewPushSubscription) {
    return this.api.invoke(subscribePush, { body });
  }

  unsubscribePush(endpoint: string) {
    return this.api.invoke(unsubscribePush, { body: { endpoint } });
  }

  compareList() {
    return this.preload.take(...this.compareListCall());
  }

  compareListCall() {
    return [comparePeople, {}] as const;
  }

  compare(username: string) {
    return this.preload.take(...this.compareCall(username));
  }

  compareCall(username: string) {
    return [compareWith, { username }] as const;
  }
}
