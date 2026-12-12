import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  CalendarLayer,
  CalendarView,
  CheckinResult,
  EpisodeDetail,
  EpisodeGroup,
  MyEpisode,
  MyShow,
  SeasonDetail,
  SeasonStateKind,
  ShowComment,
  ShowDetail,
  ShowStatus,
  TimelineEvent,
  UpNextItem,
} from './series-models';

const BASE = '/api/v1';

/**
 * The series endpoints of the M4 contract. Plain HttpClient until the backend's spec has them;
 * then each method switches to `Api.invoke(generatedFn, …)` behind the same signatures.
 */
@Injectable({ providedIn: 'root' })
export class SeriesApi {
  private readonly http = inject(HttpClient);

  show(id: number, group: string | null): Promise<ShowDetail> {
    return this.get(`/shows/${id}`, group ? { group } : {});
  }

  season(id: number, n: number, group: string | null): Promise<SeasonDetail> {
    return this.get(`/shows/${id}/seasons/${n}`, group ? { group } : {});
  }

  episode(id: number, group: string | null): Promise<EpisodeDetail> {
    return this.get(`/episodes/${id}`, group ? { group } : {});
  }

  /** Episode comments: the M3 thread API with `episode`. */
  episodeComments(titleId: number, group: string, episode: number): Promise<ShowComment[]> {
    return this.get(`/titles/${titleId}/comments`, { group, episode });
  }

  postEpisodeComment(
    titleId: number,
    episode: number,
    body: { bodyMd: string; spoiler?: boolean },
  ): Promise<ShowComment> {
    return this.send('POST', `/titles/${titleId}/comments`, { ...body, episode });
  }

  checkin(episodeId: number, body: { at?: string; run?: boolean } = {}): Promise<CheckinResult> {
    return this.send('POST', `/episodes/${episodeId}/checkin`, body);
  }

  undoWatch(watchId: number): Promise<void> {
    return this.send('DELETE', `/watches/${watchId}`);
  }

  undo(token: string): Promise<unknown> {
    return this.send('POST', `/undo/${encodeURIComponent(token)}`);
  }

  episodeOpinion(
    episodeId: number,
    body: { s?: number | null; t?: 1 | -1 | null },
  ): Promise<MyEpisode> {
    return this.send('PUT', `/episodes/${episodeId}/opinion`, body);
  }

  reaction(episodeId: number, emoji: string, on: boolean): Promise<MyEpisode> {
    return this.send(
      on ? 'PUT' : 'DELETE',
      `/episodes/${episodeId}/reactions/${encodeURIComponent(emoji)}`,
    );
  }

  seasons(
    showId: number,
    body: { a?: string; states: { n: number; state: SeasonStateKind; upto?: number }[] },
  ): Promise<MyShow> {
    return this.send('PUT', `/shows/${showId}/seasons`, body);
  }

  settings(
    showId: number,
    body: { status?: ShowStatus | null; includeSpecials?: boolean | null },
  ): Promise<MyShow> {
    return this.send('PUT', `/shows/${showId}/settings`, body);
  }

  startRewatch(showId: number): Promise<MyShow> {
    return this.send('POST', `/shows/${showId}/rewatch`);
  }

  endRewatch(showId: number): Promise<MyShow> {
    return this.send('DELETE', `/shows/${showId}/rewatch`);
  }

  episodeGroups(showId: number): Promise<EpisodeGroup[]> {
    return this.get(`/shows/${showId}/episode-groups`);
  }

  suggestOrder(showId: number, body: { groupId: string; note?: string }): Promise<void> {
    return this.send('POST', `/shows/${showId}/episode-order-suggestions`, body);
  }

  upNext(): Promise<UpNextItem[]> {
    return this.get('/me/up-next');
  }

  calendar(params: {
    from: string;
    to: string;
    layers: readonly CalendarLayer[];
    specials: boolean;
  }): Promise<CalendarView> {
    return this.get('/me/calendar', {
      from: params.from,
      to: params.to,
      layers: params.layers.join(','),
      specials: String(params.specials),
    });
  }

  ical(): Promise<{ url?: string | null }> {
    return this.get('/me/ical');
  }

  newIcal(): Promise<{ url: string }> {
    return this.send('POST', '/me/ical');
  }

  stopIcal(): Promise<void> {
    return this.send('DELETE', '/me/ical');
  }

  /** M3 thread API: a person's thread (`on`) or the discussion. */
  comments(titleId: number, group: string, on?: number): Promise<ShowComment[]> {
    return this.get(`/titles/${titleId}/comments`, on == null ? { group } : { group, on });
  }

  postComment(
    titleId: number,
    body: { bodyMd: string; onUser?: number; spoiler?: boolean },
  ): Promise<ShowComment> {
    return this.send('POST', `/titles/${titleId}/comments`, body);
  }

  timeline(titleId: number, group: string): Promise<TimelineEvent[]> {
    return this.get(`/titles/${titleId}/timeline`, { group });
  }

  private get<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
    return firstValueFrom(this.http.get<T>(BASE + path, { params }));
  }

  private send<T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
    return firstValueFrom(this.http.request<T>(method, BASE + path, { body }));
  }
}
