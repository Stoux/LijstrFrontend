import type { Route } from '@playwright/test';
import type {
  AuditEntry,
  ConnectionSummary,
  Duplicate,
  FeedbackItem,
  JobView,
  Meme,
  OrderSuggestionView,
  Quote,
  TitleSummary,
  UnmatchedTitle,
  UserRef,
} from '../src/app/core/api/models';

export const NOT_ADMIN = Symbol('not-admin');

const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

// fictional titles only
function summary(id: number, title: string, year: number, tmdbId: number): TitleSummary {
  return {
    id,
    displayTitle: title,
    originalTitle: title,
    kind: 'movie',
    tmdbId,
    year,
    posterPath: null,
  };
}

function problem(status: number, errorCode: string, reason?: string) {
  return (route: Route) =>
    route.fulfill({
      status,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status, errorCode, title: errorCode, reason }),
    });
}

/**
 * The M9 admin endpoints (data's contract): quotes and memes, the unmatched queue, duplicates and
 * match fixes, episode-order suggestions, connections, jobs, feedback and the audit log with undo.
 */
export class AdminMock {
  quotes: Quote[] = [{ id: 1, quote: 'Popcorn is ook groente.' }];
  memes: Meme[] = [];
  unmatched: UnmatchedTitle[] = [
    {
      id: 1,
      oldMovieId: 1611,
      oldTitle: 'Harbour Lights (Director’s Cut)',
      year: 2016,
      waiting: 6,
      candidates: [
        { title: 'Harbour Lights', tmdbId: 7001, year: 2016 },
        { title: 'Harbour Nights', tmdbId: 7002, year: 2015 },
      ],
      discarded: false,
      skipped: false,
    },
    {
      id: 2,
      oldMovieId: 233,
      oldTitle: 'Glass Orchrad',
      year: 2001,
      waiting: 4,
      candidates: [{ title: 'The Glass Orchard', tmdbId: 7003, year: 2001 }],
      discarded: false,
      skipped: false,
    },
    {
      id: 3,
      oldMovieId: 12,
      oldTitle: 'Test test',
      year: null,
      waiting: 1,
      candidates: [],
      discarded: false,
      skipped: false,
    },
  ];
  duplicates: Duplicate[] = [
    {
      a: { title: summary(41, 'Salt Dunes', 2019, 8101), ratings: 9 },
      b: { title: summary(42, 'Salt Dunes (3D)', 2019, 8101), ratings: 2 },
      why: 'imdb',
    },
  ];
  /** TMDB ids that are already a title (rematch → 409 tmdb_taken). */
  byTmdb = new Map<number, TitleSummary>([[9001, summary(77, 'Copper Moon', 2012, 9001)]]);
  suggestions: OrderSuggestionView[] = [
    {
      id: 1,
      createdAt: '2026-12-10T19:00:00Z',
      currentOrder: 'aired',
      groupId: 'g-dvd',
      groupName: 'DVD-volgorde',
      note: 'Zo was het bedoeld',
      show: { ...summary(5001, 'Night Frontier', 2002, 1437), kind: 'show' },
      suggestedBy: null,
    },
  ];
  connections: ConnectionSummary[] = [
    {
      id: 1,
      kind: 'jellyfin',
      name: 'Mediaserver thuis',
      ownerId: 1,
      autoLog: true,
      webhook: true,
      access: 3,
      mappedAccounts: 2,
      lastOkAt: '2026-12-12T08:00:00Z',
      lastSyncAt: '2026-12-12T08:00:00Z',
      healthy: true,
    },
    {
      id: 2,
      kind: 'plex',
      name: 'Zolderserver',
      ownerId: 2,
      autoLog: false,
      webhook: false,
      access: 1,
      mappedAccounts: 0,
      lastOkAt: null,
      healthy: false,
    },
  ];
  jobs: JobView[] = [
    {
      name: 'imdb-ratings',
      cron: '0 0 5 * * *',
      running: false,
      last: {
        id: 11,
        status: 'succeeded',
        startedAt: '2026-12-12T05:00:00Z',
        durationMs: 112000,
      },
      recent: [],
    },
    {
      name: 'mdblist-scores',
      cron: '0 5 0 * * *',
      running: false,
      last: {
        id: 12,
        status: 'failed',
        startedAt: '2026-12-12T00:05:00Z',
        durationMs: 41000,
        error: 'MDBList: 429 Too Many Requests',
      },
      recent: [],
    },
    { name: 'tmdb-episodes', cron: null, running: false, last: null, recent: [] },
  ];
  feedback: FeedbackItem[] = [
    {
      id: 1,
      at: '2026-12-12T21:00:00Z',
      text: 'De grafiek springt bij het laden',
      pageUrl: '/stats',
      hasScreenshot: true,
      status: 'new',
      user: null,
    },
    {
      id: 2,
      at: '2026-12-11T20:00:00Z',
      text: 'Kan de lijst ook op jaar?',
      pageUrl: '/films',
      hasScreenshot: false,
      status: 'seen',
      user: null,
    },
  ];
  audit: AuditEntry[] = [
    {
      id: 1,
      action: 'title.merge',
      actorId: 1,
      at: '2026-12-11T21:40:00Z',
      target: { kind: 'title', id: 41 },
      undoable: true,
    },
  ];
  private nextId = 100;

  constructor(private readonly users: UserRef[]) {}

  dispatch(
    method: string,
    path: string,
    body: Record<string, unknown>,
    query: URLSearchParams,
    actorId: number,
  ): unknown {
    let m: RegExpMatchArray | null;
    // quotes / memes
    for (const kind of ['quotes', 'memes'] as const) {
      const list = this[kind] as { id: number }[];
      if (path === `/admin/${kind}` && method === 'GET') return list;
      if (path === `/admin/${kind}` && method === 'POST') {
        const row = { ...body, id: this.nextId++ };
        list.push(row);
        return row;
      }
      if ((m = path.match(new RegExp(`^/admin/${kind}/(\\d+)$`)))) {
        const id = Number(m[1]);
        const i = list.findIndex((x) => x.id === id);
        if (i < 0) return problem(404, 'not_found');
        if (method === 'DELETE') {
          list.splice(i, 1);
          return undefined;
        }
        list[i] = { ...body, id };
        return list[i];
      }
    }
    // unmatched
    if (path === '/admin/unmatched-titles' && method === 'GET') {
      return query.get('open') === 'true'
        ? this.unmatched.filter((x) => !x.resolvedAt && !x.discarded)
        : this.unmatched;
    }
    if ((m = path.match(/^\/admin\/unmatched-titles\/(\d+)\/(resolve|skip|discard)$/))) {
      const row = this.unmatched.find((x) => x.id === Number(m?.[1]));
      if (!row) return problem(404, 'not_found');
      if (m[2] === 'skip') row.skipped = !!body['skipped'];
      if (m[2] === 'discard') row.discarded = true;
      if (m[2] === 'resolve') {
        const tmdbId = Number(body['tmdbId']);
        const c = row.candidates.find((x) => x.tmdbId === tmdbId);
        row.resolvedAt = '2026-12-13T10:00:00Z';
        row.resolvedTitle = summary(
          this.nextId++,
          c?.title ?? row.oldTitle,
          row.year ?? 2000,
          tmdbId,
        );
      }
      if (m[2] !== 'skip')
        this.log(actorId, `unmatched.${m[2]}`, { kind: 'title', id: row.id }, m[2] === 'discard');
      return m[2] === 'resolve'
        ? {
            unmatched: row,
            attached: {
              ratings: row.waiting,
              comments: 0,
              keptExisting: 0,
              listItems: 0,
              states: 0,
              watches: 0,
            },
          }
        : row;
    }
    // titles
    if (path === '/admin/titles/duplicates' && method === 'GET') return this.duplicates;
    if (path === '/admin/titles/duplicates/dismiss' && method === 'POST') {
      this.duplicates = this.duplicates.filter(
        (d) => d.a.title.id !== body['a'] || d.b.title.id !== body['b'],
      );
      return undefined;
    }
    if (path === '/admin/titles/merge' && method === 'POST') {
      const keep =
        this.duplicates.flatMap((d) => [d.a.title, d.b.title]).find((t) => t.id === body['keep']) ??
        [...this.byTmdb.values()].find((t) => t.id === body['keep']) ??
        summary(Number(body['keep']), 'Titel', 2000, 0);
      this.duplicates = this.duplicates.filter(
        (d) => ![d.a.title.id, d.b.title.id].includes(Number(body['drop'])),
      );
      this.log(actorId, 'title.merge', { kind: 'title', id: keep.id }, true);
      return { keep, moved: { ratings: 2, watches: 1 } };
    }
    if ((m = path.match(/^\/admin\/titles\/by-tmdb\/(\d+)$/))) {
      return this.byTmdb.get(Number(m[1])) ?? problem(404, 'not_found');
    }
    if ((m = path.match(/^\/admin\/titles\/(\d+)\/(refresh|rematch)$/))) {
      const id = Number(m[1]);
      const tmdbId = Number(body['tmdbId'] ?? 1000 + id);
      if (m[2] === 'rematch' && this.byTmdb.has(tmdbId))
        return problem(409, 'conflict', 'tmdb_taken');
      if (m[2] === 'rematch') this.log(actorId, 'title.rematch', { kind: 'title', id }, true);
      return summary(id, `Titel ${id}`, 2010, tmdbId);
    }
    // episode order
    if (path === '/admin/episode-order-suggestions' && method === 'GET') return this.suggestions;
    if ((m = path.match(/^\/admin\/episode-order-suggestions\/(\d+)\/(approve|reject)$/))) {
      this.suggestions = this.suggestions.filter((s) => s.id !== Number(m?.[1]));
      return m[2] === 'approve' ? { order: 'group', groupId: 'g-dvd' } : undefined;
    }
    if ((m = path.match(/^\/admin\/shows\/(\d+)\/episode-order$/)) && method === 'PUT') {
      const groupId = (body['groupId'] as string | null | undefined) ?? null;
      return { order: groupId ? 'group' : 'aired', groupId };
    }
    // connections
    if (path === '/admin/connections' && method === 'GET') {
      return {
        connections: this.connections,
        users: Object.fromEntries(this.users.map((u) => [u.id, u])),
      };
    }
    // jobs
    if (path === '/admin/jobs' && method === 'GET') {
      const now = this.jobs.map((j) => ({ ...j }));
      // a started job is done by the next look
      for (const j of this.jobs) {
        if (j.running) {
          j.running = false;
          j.last = {
            id: this.nextId++,
            status: 'succeeded',
            startedAt: '2026-12-13T10:00:00Z',
            durationMs: 8000,
          };
        }
      }
      return now;
    }
    if ((m = path.match(/^\/admin\/jobs\/([^/]+)\/run$/))) {
      const job = this.jobs.find((j) => j.name === m?.[1]);
      if (!job) return problem(404, 'not_found');
      if (job.running) return problem(409, 'conflict');
      job.running = true;
      this.log(actorId, 'job.run', { kind: 'job', id: null }, false);
      return { runId: this.nextId++ };
    }
    // feedback
    if (path === '/admin/feedback' && method === 'GET') {
      const status = query.get('status');
      return status ? this.feedback.filter((f) => f.status === status) : this.feedback;
    }
    if ((m = path.match(/^\/admin\/feedback\/(\d+)\/screenshot$/))) {
      return (route: Route) => route.fulfill({ contentType: 'image/gif', body: GIF });
    }
    if ((m = path.match(/^\/admin\/feedback\/(\d+)$/)) && method === 'PATCH') {
      const item = this.feedback.find((f) => f.id === Number(m?.[1]));
      if (item) item.status = String(body['status']);
      return undefined;
    }
    // audit
    if (path === '/admin/audit' && method === 'GET') return this.auditPage(query);
    if ((m = path.match(/^\/admin\/audit\/(\d+)\/undo$/))) {
      const entry = this.audit.find((e) => e.id === Number(m?.[1]));
      if (!entry?.undoable || entry.undoneBy) return problem(409, 'conflict');
      const undo = this.log(actorId, `${entry.action}.undo`, entry.target, false);
      entry.undoneBy = undo.id;
      return this.auditPage(new URLSearchParams());
    }
    return NOT_ADMIN;
  }

  private log(
    actorId: number,
    action: string,
    target: AuditEntry['target'],
    undoable: boolean,
  ): AuditEntry {
    const entry: AuditEntry = {
      id: this.nextId++,
      action,
      actorId,
      at: '2026-12-13T10:00:00Z',
      target,
      undoable,
    };
    this.audit.unshift(entry);
    return entry;
  }

  private auditPage(query: URLSearchParams) {
    const area = query.get('area');
    const before = Number(query.get('before') ?? 0);
    const entries = this.audit
      .filter((e) => !area || e.action.startsWith(`${area}.`))
      .filter((e) => !before || e.id < before)
      .slice(0, 50);
    const titles = Object.fromEntries(
      this.duplicates.flatMap((d) => [d.a.title, d.b.title]).map((t) => [t.id, t]),
    );
    return {
      entries,
      users: Object.fromEntries(this.users.map((u) => [u.id, u])),
      titles: { 41: summary(41, 'Salt Dunes', 2019, 8101), ...titles },
    };
  }
}
