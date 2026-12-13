import type { Route } from '@playwright/test';
import type { ImportHint } from '../src/app/core/api/models';
import type {
  CalendarItem,
  CalendarView,
  CheckinResult,
  Ep,
  EpisodeGroup,
  ProfileShowsView,
  SeriesOp,
  SeriesOverlay,
  SeriesSnapshot,
  ShowCard,
  ShowComment,
  TimelineEvent,
  UpNextItem,
  UserRef,
} from '../src/app/series/data/series-models';
import {
  TODAY,
  type WorldShow,
  checkIn,
  episodeDetail,
  members,
  myShowOf,
  seriesOverlay,
  seriesSnapshot,
  seasonDetail,
  seriesWorld,
  showDetail,
  writeOpinion,
} from './series-fixture';

export const NOT_SERIES = Symbol('not-series');

export interface SeriesContext {
  meId: number | null;
  pins: number[];
  ifNoneMatch: string | undefined;
  query: URLSearchParams;
  servers: SeriesOverlay['servers'];
}

type Result = unknown | ((route: Route) => Promise<void>) | typeof NOT_SERIES;

/** The M4 series endpoints over a seeded world of fictional shows. */
export class SeriesMock {
  readonly people: UserRef[];
  readonly world: WorldShow[];
  snapshot: SeriesSnapshot;
  comments: ShowComment[] = [];
  /** Old-site lines per show for the viewer, on the show page while unscored. */
  hints = new Map<number, ImportHint>();
  private watchId = 100;
  icalUrl: string | null = null;

  /** Every show someone started, last watched first, with their list op. */
  private profile(userId: number): ProfileShowsView {
    const shows = this.snapshot.rows
      .map((row) => ({ row, op: row.ops.find((o) => o.u === userId) }))
      .filter((x) => x.op && x.op.seen > 0)
      .sort((a, b) => String(b.op?.d).localeCompare(String(a.op?.d)))
      .map(({ row, op }) => ({
        id: row.id,
        title: row.title,
        year: row.year,
        poster: null,
        op: op as SeriesOp,
      }));
    const scored = shows.filter((s) => s.op.s != null).map((s) => s.op.s as number);
    return {
      stats: {
        shows: shows.length,
        watching: shows.filter((s) => s.op.st === 'watching').length,
        finished: shows.filter((s) => s.op.tier === 'done').length,
        episodes: shows.reduce((n, s) => n + s.op.seen, 0),
        avg: scored.length
          ? Math.round((10 * scored.reduce((a, b) => a + b, 0)) / scored.length) / 10
          : null,
      },
      shows,
      // the last two episodes of each started show, two days apart
      diary: shows.slice(0, 6).flatMap((s, i) =>
        [1, 2].map((e) => ({
          id: s.id,
          episodeId: s.id * 10_000 + 100 + e,
          s: 1,
          e,
          at: `2026-12-${String(10 - i).padStart(2, '0')}T2${e}:00:00Z`,
          precision: 'exact' as const,
          rewatch: false,
        })),
      ),
      user: {
        user: this.people.find((p) => p.id === userId) as UserRef,
        profilePublic: false,
      },
    };
  }

  /** Watching shows (and runs), first unseen episode, last watched first; the first 8. */
  private upNext(viewerId: number): UpNextItem[] {
    const items: UpNextItem[] = [];
    for (const show of this.world) {
      const mine = myShowOf(show, viewerId);
      const card: ShowCard = { id: show.id, title: show.title, poster: null };
      if (mine.run?.progress.next) {
        const p = mine.run.progress;
        items.push({
          show: card,
          ep: { ...(p.next as Ep), name: null },
          run: mine.run.id,
          behind: p.aired - p.seen,
          lastAt: `${TODAY}T21:00:00Z`,
        });
      }
      const p = mine.progress;
      if (p.status === 'watching' && p.next) {
        items.push({
          show: card,
          ep: { ...p.next, name: null },
          run: null,
          behind: p.aired - p.seen,
          lastAt: p.lastAt,
        });
      }
    }
    return items.sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt))).slice(0, 8);
  }

  /**
   * Two items a day across the range, relative to the browser's today: aired episodes of a show
   * you watch (seen when over a week old), plus premieres and a show from reviewers.
   */
  private calendar(from: string, to: string): CalendarView {
    const watching = this.world.filter((s) => s.viewers.some((v) => v.user.id === 1 && !v.stopped));
    const today = new Date().toISOString().slice(0, 10);
    const items: CalendarItem[] = [];
    const card = (s: WorldShow): ShowCard => ({ id: s.id, title: s.title, poster: null });
    for (let d = new Date(`${from}T12:00:00Z`); d.toISOString().slice(0, 10) < to;) {
      const key = d.toISOString().slice(0, 10);
      const n = Math.floor(d.getTime() / 86_400_000);
      const show = watching[n % watching.length];
      const e = (n % 6) + 1;
      items.push({
        date: key,
        at: `${key}T20:00:00Z`,
        kind: 'episode',
        layer: 'watching',
        show: card(show),
        ep: { id: show.id * 10_000 + 100 + e, s: 1, e, name: null },
        seen: key < today && Math.floor((Date.parse(today) - d.getTime()) / 86_400_000) > 7,
      });
      if (n % 3 === 0) {
        const other = this.world[(n * 7) % this.world.length];
        items.push({
          date: key,
          at: null,
          kind: n % 2 ? 'premiere' : 'episode',
          layer: n % 2 ? 'returning' : 'reviewers',
          show: card(other),
          ep: { id: other.id * 10_000 + 101, s: 1, e: 1, name: null },
          seen: false,
        });
      }
      if (n % 5 === 0) {
        // a film from your Wil zien comes out: no episode, `show` is the film
        items.push({
          date: key,
          at: null,
          kind: 'release',
          layer: 'wish',
          show: { id: 3, title: 'De Stille Rivier', poster: null },
          seen: false,
        });
      }
      d = new Date(d.getTime() + 86_400_000);
    }
    return { items, backlog: 7 };
  }

  constructor(base: UserRef[]) {
    this.people = members(base);
    this.world = seriesWorld(this.people);
    this.snapshot = seriesSnapshot(this.world, this.people);
    const [a, b] = this.people;
    this.comments = [
      this.comment(1, b, 'Wie kijkt er mee met de rewatch vanaf seizoen 1?', false),
      this.comment(2, a, 'De finale van seizoen 3 blijft de beste aflevering.', true),
    ];
  }

  show(id: number): WorldShow | undefined {
    return this.world.find((s) => s.id === id);
  }

  dispatch(
    method: string,
    path: string,
    body: Record<string, unknown>,
    ctx: SeriesContext,
  ): Result {
    let m: RegExpMatchArray | null;
    const me = this.people.find((p) => p.id === ctx.meId);
    if (method === 'GET' && /^\/groups\/[^/]+\/shows$/.test(path)) {
      const etag = `W/"shows-${this.snapshot.version}"`;
      if (ctx.ifNoneMatch === etag) {
        return (route: Route) => route.fulfill({ status: 304, headers: { ETag: etag } });
      }
      return (route: Route) => route.fulfill({ json: this.snapshot, headers: { ETag: etag } });
    }
    if (method === 'GET' && /^\/groups\/[^/]+\/shows\/me$/.test(path)) {
      return { ...seriesOverlay(ctx.pins), servers: ctx.servers };
    }
    if ((m = path.match(/^\/shows\/(\d+)(\/.*)?$/))) {
      const show = this.show(Number(m[1]));
      return show ? this.onShow(show, method, m[2] ?? '', body, me) : NOT_SERIES;
    }
    if (method === 'POST' && (m = path.match(/^\/episodes\/(\d+)\/checkin$/)) && me) {
      const id = Number(m[1]);
      const show = this.show(Math.floor(id / 10_000));
      if (!show) return NOT_SERIES;
      const { progress } = checkIn(show, me, id, body['run'] === true);
      const season = Math.floor((id % 10_000) / 100);
      const last = id % 100 === show.aired[season - 1];
      const result: CheckinResult = {
        watchId: ++this.watchId,
        mine: { id, seen: true, reactions: [] },
        progress,
        upNext: progress.next ?? null,
        finale: last ? { n: season, calculated: 7.6 } : null,
        seriesEnd: last && season === show.aired.length && show.status !== 'returning',
      };
      return result;
    }
    if (method === 'DELETE' && /^\/watches\/\d+$/.test(path)) return undefined;
    if (method === 'GET' && (m = path.match(/^\/users\/([^/]+)\/shows$/))) {
      const user = this.people.find((p) => p.username === decodeURIComponent(m?.[1] ?? ''));
      return user ? this.profile(user.id) : NOT_SERIES;
    }
    if (method === 'GET' && path === '/me/up-next' && me) {
      return this.upNext(me.id);
    }
    if (method === 'GET' && path === '/me/calendar') {
      return this.calendar(ctx.query.get('from') ?? TODAY, ctx.query.get('to') ?? TODAY);
    }
    if (path === '/me/ical') {
      if (method === 'POST') {
        this.icalUrl = `http://localhost/ical/tok${++this.watchId}.ics`;
      } else if (method === 'DELETE') {
        this.icalUrl = null;
        return undefined;
      }
      return { url: this.icalUrl };
    }
    if ((m = path.match(/^\/episodes\/(\d+)(\/.*)?$/))) {
      const id = Number(m[1]);
      const show = this.show(Math.floor(id / 10_000));
      const rest = m[2] ?? '';
      if (!show) return NOT_SERIES;
      if (method === 'GET' && rest === '') return episodeDetail(show, id, me?.id ?? null);
      if (!me) return NOT_SERIES;
      if (method === 'PUT' && rest === '/opinion') return writeOpinion(show, me.id, id, body);
      const rx = rest.match(/^\/reactions\/(.+)$/);
      if (rx) {
        return writeOpinion(show, me.id, id, {
          toggle: decodeURIComponent(rx[1]),
          on: method === 'PUT',
        });
      }
      return NOT_SERIES;
    }
    // shared title routes: only for series ids, films answer the rest
    const title = path.match(/^\/titles\/(\d+)\/(comments|timeline|state)$/);
    if (!title || !this.show(Number(title[1]))) {
      return NOT_SERIES;
    }
    if (title[2] === 'state' && method === 'PUT') {
      const show = this.show(Number(title[1])) as WorldShow;
      if (body['a']) show.answer = body['a'] as WorldShow['answer'];
      return {
        titleId: show.id,
        a: show.answer ?? 'none',
        w: body['w'] === true,
        watches: [],
        earlier: [],
        noScoreOk: false,
      };
    }
    if (title[2] === 'comments') {
      if (method === 'POST' && me) {
        const c = this.comment(
          this.comments.length + 1,
          me,
          String(body['bodyMd']),
          body['spoiler'] === true,
        );
        if (body['onUser'] == null && body['episodeId'] == null) this.comments.push(c);
        return c;
      }
      if (ctx.query.has('episode')) {
        return [this.comment(91, this.people[1], 'Die cliffhanger, zeg.', false)];
      }
      if (ctx.query.has('on')) {
        return [this.comment(90, this.people[3], 'Kijk je nog verder?', false)];
      }
      return this.comments;
    }
    if (method === 'GET' && title[2] === 'timeline') {
      return this.timeline();
    }
    return NOT_SERIES;
  }

  private onShow(
    show: WorldShow,
    method: string,
    rest: string,
    body: Record<string, unknown>,
    me: UserRef | undefined,
  ): Result {
    if (method === 'GET' && rest === '') {
      const detail = showDetail(show, me?.id ?? null);
      const hint = this.hints.get(show.id);
      return hint && detail.me && detail.me.rating?.s == null
        ? { ...detail, me: { ...detail.me, hint } }
        : detail;
    }
    const season = rest.match(/^\/seasons\/(\d+)$/);
    if (method === 'GET' && season) return seasonDetail(show, Number(season[1]), me?.id ?? null);
    if (method === 'GET' && rest === '/episode-groups') {
      const groups: EpisodeGroup[] = [
        {
          id: 'g-dvd',
          name: 'DVD-volgorde',
          type: 'dvd',
          seasons: show.aired.length,
          episodes: 120,
        },
        { id: 'g-story', name: 'Verhaalvolgorde', type: 'story', seasons: 3, episodes: 118 },
      ];
      return groups;
    }
    if (method === 'POST' && rest === '/episode-order-suggestions') {
      return {
        id: 1,
        groupId: String(body['groupId']),
        currentOrder: 'aired',
        createdAt: `${TODAY}T12:00:00Z`,
      };
    }
    if (!me) return NOT_SERIES;
    const mine = show.viewers.find((v) => v.user.id === me.id);
    if (method === 'PUT' && rest === '/seasons') {
      const states = (body['states'] as { n: number; state: string; upto?: number }[]) ?? [];
      // contiguous ✓ / t/m from S1 become episodes seen in order
      let seen = 0;
      for (const st of states) {
        if (st.state === 'all') seen += show.aired[st.n - 1] ?? 0;
        else if (st.state === 'upto') {
          seen += st.upto ?? 0;
          break;
        } else break;
      }
      checkIn(show, me, show.id * 10_000 + 101, false);
      const v = show.viewers.find((x) => x.user.id === me.id);
      if (v) v.seen = seen;
      return myShowOf(show, me.id);
    }
    if (method === 'PUT' && rest === '/settings') {
      if (mine && 'status' in body) mine.stopped = body['status'] === 'stopped';
      return myShowOf(show, me.id);
    }
    if (rest === '/rewatch') {
      show.run = method === 'POST' ? 0 : null;
      return myShowOf(show, me.id);
    }
    if (method === 'POST' && rest === '/log') {
      const s = (body['rating'] as { s?: number } | null)?.s ?? null;
      const n = body['season'] as number | null;
      if (mine && s !== null) {
        if (n) {
          mine.seasonScores[n - 1] = s;
          mine.explicitSeasons[n - 1] = true;
        } else {
          mine.seriesScore = s;
          mine.seriesExplicit = true;
        }
      }
      return { ...myShowOf(show, me.id), undo: 'undo-log' };
    }
    return NOT_SERIES;
  }

  private comment(id: number, author: UserRef, bodyMd: string, spoiler: boolean): ShowComment {
    return {
      id,
      author,
      bodyMd,
      createdAt: `${TODAY}T${String(id % 24).padStart(2, '0')}:00:00Z`,
      deleted: false,
      spoiler,
      visibility: 'members',
      hidden: false,
      mentions: [],
      reactions: [],
    };
  }

  private timeline(): TimelineEvent[] {
    const [a, b, c] = this.people;
    return [
      { at: `${TODAY}T09:00:00Z`, kind: 'rating', user: b.id, s: 8.4 },
      { at: `${TODAY}T08:00:00Z`, kind: 'comment', user: c.id, onUser: b.id },
      { at: '2026-12-08T20:00:00Z', kind: 'rerating', user: a.id, s: 7.1, previous: 6.6 },
      { at: '2026-11-20T20:00:00Z', kind: 'watch', user: c.id, to: 'S2E4' },
      { at: '2026-03-01T12:00:00Z', kind: 'score', source: 'IMDb', from: '8.1', to: '8.2' },
    ];
  }
}
