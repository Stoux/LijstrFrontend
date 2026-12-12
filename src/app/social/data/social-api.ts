import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { apiContext } from '../../core/http/api-context';
import type {
  CompareRow,
  CompareView,
  FeedPage,
  FeedSummary,
  FeedType,
  InboxPage,
  InboxSection,
  NotificationSettings,
  PushSubscriptionBody,
  Reaction,
  SpoilerSettings,
} from './social-models';

const BASE = '/api/v1';

type Query = Record<string, string | number | undefined | null>;

function params(query: Query): HttpParams {
  let p = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') p = p.set(key, String(value));
  }
  return p;
}

/**
 * The M5 endpoints. Plain HttpClient until backend's spec lands (then the generated functions,
 * same shapes); interceptors and error handling are the same either way.
 */
@Injectable({ providedIn: 'root' })
export class SocialApi {
  private readonly http = inject(HttpClient);

  private get<T>(path: string, query: Query = {}, context?: HttpContext): Promise<T> {
    return firstValueFrom(this.http.get<T>(BASE + path, { params: params(query), context }));
  }

  private send<T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
    return firstValueFrom(this.http.request<T>(method, BASE + path, { body }));
  }

  feed(query: { group?: string | null; before?: string | null; types?: FeedType[] }) {
    return this.get<FeedPage>('/feed', {
      group: query.group,
      before: query.before,
      types: query.types?.join(','),
      limit: 40,
    });
  }

  feedSummary(group?: string | null) {
    return this.get<FeedSummary>('/feed/summary', { group });
  }

  inbox(section: InboxSection, before?: string | null) {
    return this.get<InboxPage>('/me/inbox', { section, before });
  }

  /** None = everything. */
  markRead(ids?: number[]) {
    return this.send<void>('POST', '/me/inbox/read', ids ? { ids } : {});
  }

  markDone(id: number) {
    return this.send<void>('POST', `/me/inbox/${id}/done`);
  }

  confirmSeen(suggestionId: number) {
    return this.send<void>('POST', `/me/seen-suggestions/${suggestionId}/confirm`);
  }

  dismissSeen(suggestionId: number) {
    return this.send<void>('POST', `/me/seen-suggestions/${suggestionId}/dismiss`);
  }

  /** On a rating (review) or a comment. */
  react(target: 'ratings' | 'comments', id: number, emoji: string, on: boolean) {
    return this.send<Reaction[]>(
      on ? 'PUT' : 'DELETE',
      `/${target}/${id}/reactions/${encodeURIComponent(emoji)}`,
    );
  }

  /** Admin: hide a comment for everyone else (or show it again). */
  hideComment(id: number, hide: boolean) {
    return this.send<void>(hide ? 'POST' : 'DELETE', `/admin/comments/${id}/hide`);
  }

  notifications() {
    return this.get<NotificationSettings>('/me/notifications');
  }

  saveNotifications(body: NotificationSettings) {
    return this.send<NotificationSettings>('PUT', '/me/notifications', body);
  }

  spoilers() {
    return this.get<SpoilerSettings>('/me/spoilers', {}, apiContext({ quiet: true }));
  }

  saveSpoilers(body: SpoilerSettings) {
    return this.send<SpoilerSettings>('PUT', '/me/spoilers', body);
  }

  digestPreview() {
    return this.get<{ subject: string; html: string; text: string }>('/me/digest/preview');
  }

  pushKey() {
    return this.get<{ publicKey?: string | null }>('/push/key', {}, apiContext({ quiet: true }));
  }

  subscribePush(body: PushSubscriptionBody) {
    return this.send<void>('PUT', '/me/push-subscriptions', body);
  }

  unsubscribePush(endpoint: string) {
    return this.send<void>('DELETE', '/me/push-subscriptions', { endpoint });
  }

  compareList() {
    return this.get<CompareRow[]>('/compare');
  }

  compare(username: string) {
    return this.get<CompareView>(`/compare/${encodeURIComponent(username)}`);
  }
}
