import { Injectable, inject } from '@angular/core';
import { Api } from '../../core/api/api';
import { Preload } from '../../core/preload';
import { deleteWatch } from '../../core/api/fn/my-titles/delete-watch';
import { addEpisodeReaction } from '../../core/api/fn/series/add-episode-reaction';
import { checkin } from '../../core/api/fn/series/checkin';
import { getCalendar } from '../../core/api/fn/series/get-calendar';
import { getCalendarFeed } from '../../core/api/fn/series/get-calendar-feed';
import { getEpisode } from '../../core/api/fn/series/get-episode';
import { getSeason } from '../../core/api/fn/series/get-season';
import { getShow } from '../../core/api/fn/series/get-show';
import { getUpNext } from '../../core/api/fn/series/get-up-next';
import { logShow } from '../../core/api/fn/series/log-show';
import { removeEpisodeReaction } from '../../core/api/fn/series/remove-episode-reaction';
import { revokeCalendarFeed } from '../../core/api/fn/series/revoke-calendar-feed';
import { rotateCalendarFeed } from '../../core/api/fn/series/rotate-calendar-feed';
import { setEpisodeOpinion } from '../../core/api/fn/series/set-episode-opinion';
import { setSeasonStates } from '../../core/api/fn/series/set-season-states';
import { setShowSettings } from '../../core/api/fn/series/set-show-settings';
import { startRewatch } from '../../core/api/fn/series/start-rewatch';
import { stopRewatch } from '../../core/api/fn/series/stop-rewatch';
import { undoShow } from '../../core/api/fn/series/undo-show';
import { listEpisodeGroups } from '../../core/api/fn/shows/list-episode-groups';
import { suggestEpisodeOrder } from '../../core/api/fn/shows/suggest-episode-order';
import { getComments } from '../../core/api/fn/titles/get-comments';
import { getTitleTimeline } from '../../core/api/fn/titles/get-title-timeline';
import { postComment } from '../../core/api/fn/titles/post-comment';
import type {
  EpisodeOpinionRequest,
  FeedUrl,
  SeasonsRequest,
  ShowLogRequest,
  ShowSettingsRequest,
} from '../../core/api/models';
import type {
  CalendarLayer,
  CalendarView,
  CheckinResult,
  EpisodeDetail,
  EpisodeGroup,
  MyEpisode,
  MyShow,
  SeasonDetail,
  ShowComment,
  ShowDetail,
  TimelineEvent,
  UpNextItem,
} from './series-models';

interface CalendarQuery {
  from: string;
  to: string;
  layers: readonly CalendarLayer[];
  specials: boolean;
}

/** The series endpoints, as the series screens use them (thin over the generated client). */
@Injectable({ providedIn: 'root' })
export class SeriesApi {
  private readonly api = inject(Api);
  private readonly preload = inject(Preload);

  // the pages' main calls: taken from their route when it started them (core/preload.ts)
  show(id: number, group: string | null): Promise<ShowDetail> {
    return this.preload.take(getShow, { id, group: group ?? undefined });
  }

  season(id: number, n: number, group: string | null): Promise<SeasonDetail> {
    return this.preload.take(getSeason, { id, n, group: group ?? undefined });
  }

  episode(id: number, group: string | null): Promise<EpisodeDetail> {
    return this.preload.take(getEpisode, { id, group: group ?? undefined });
  }

  episodeComments(titleId: number, group: string, episode: number): Promise<ShowComment[]> {
    return this.api.invoke(getComments, { id: titleId, group, episode });
  }

  postEpisodeComment(
    titleId: number,
    episode: number,
    body: { bodyMd: string; spoiler?: boolean },
  ): Promise<ShowComment> {
    return this.api.invoke(postComment, { id: titleId, body: { ...body, episodeId: episode } });
  }

  checkin(episodeId: number, body: { at?: string; run?: boolean } = {}): Promise<CheckinResult> {
    return this.api.invoke(checkin, { id: episodeId, body });
  }

  /** Ongedaan after a check-in. */
  async undoWatch(watchId: number): Promise<void> {
    await this.api.invoke(deleteWatch, { id: watchId });
  }

  /** Undo of a bulk write (seasons, log). */
  undo(token: string): Promise<MyShow> {
    return this.api.invoke(undoShow, { token });
  }

  episodeOpinion(episodeId: number, body: EpisodeOpinionRequest): Promise<MyEpisode> {
    return this.api.invoke(setEpisodeOpinion, { id: episodeId, body });
  }

  reaction(episodeId: number, emoji: string, on: boolean): Promise<MyEpisode> {
    return this.api.invoke(on ? addEpisodeReaction : removeEpisodeReaction, {
      id: episodeId,
      emoji,
    });
  }

  seasons(showId: number, body: SeasonsRequest): Promise<MyShow> {
    return this.api.invoke(setSeasonStates, { id: showId, body });
  }

  /** A season (`season`) or series rating, with an undo token in the answer. */
  log(showId: number, body: ShowLogRequest): Promise<MyShow> {
    return this.api.invoke(logShow, { id: showId, body });
  }

  settings(showId: number, body: ShowSettingsRequest): Promise<MyShow> {
    return this.api.invoke(setShowSettings, { id: showId, body });
  }

  startRewatch(showId: number): Promise<MyShow> {
    return this.api.invoke(startRewatch, { id: showId });
  }

  endRewatch(showId: number): Promise<MyShow> {
    return this.api.invoke(stopRewatch, { id: showId });
  }

  episodeGroups(showId: number): Promise<EpisodeGroup[]> {
    return this.api.invoke(listEpisodeGroups, { id: showId });
  }

  async suggestOrder(showId: number, body: { groupId: string; note?: string }): Promise<void> {
    await this.api.invoke(suggestEpisodeOrder, { id: showId, body });
  }

  upNext(): Promise<UpNextItem[]> {
    return this.preload.take(getUpNext, {});
  }

  calendar(params: CalendarQuery): Promise<CalendarView> {
    return this.preload.take(...this.calendarCall(params));
  }

  /** The call [calendar] makes, for a route to start. */
  calendarCall(params: CalendarQuery) {
    return [getCalendar, { ...params, layers: params.layers.join(',') }] as const;
  }

  ical(): Promise<FeedUrl> {
    return this.api.invoke(getCalendarFeed, {});
  }

  newIcal(): Promise<FeedUrl> {
    return this.api.invoke(rotateCalendarFeed, {});
  }

  async stopIcal(): Promise<void> {
    await this.api.invoke(revokeCalendarFeed, {});
  }

  /** A person's thread (`on`) or the discussion. */
  /** With `season`: the thread on their review of that season. */
  comments(titleId: number, group: string, on?: number, season?: number): Promise<ShowComment[]> {
    return this.api.invoke(getComments, { id: titleId, group, on, season });
  }

  postComment(
    titleId: number,
    body: { bodyMd: string; onUser?: number; season?: number; spoiler?: boolean },
  ): Promise<ShowComment> {
    return this.api.invoke(postComment, { id: titleId, body });
  }

  timeline(titleId: number, group: string): Promise<TimelineEvent[]> {
    return this.api.invoke(getTitleTimeline, { id: titleId, group });
  }
}
