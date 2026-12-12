import type { Route } from '@playwright/test';
import type {
  AccountView,
  ConnectionKind,
  ConnectionView,
  PlaybackSuggestionView,
  RequestTarget,
  SeerrTarget,
  ServerCopy,
  UserRef,
} from '../src/app/core/api/models';

export const NOT_INTEGRATIONS = Symbol('not-integrations');

type Result = unknown | ((route: Route) => Promise<void>) | typeof NOT_INTEGRATIONS;

const problem = (status: number, errorCode: string, detail?: string) => (route: Route) =>
  route.fulfill({
    status,
    contentType: 'application/problem+json',
    json: { status, title: errorCode, errorCode, detail },
  });

// Fictional servers, accounts and titles only.
const ACCOUNTS: [string, string][] = [
  ['srv-1', 'robin'],
  ['srv-2', 'fleur.w'],
  ['srv-3', 'woonkamer'],
  ['srv-4', 'gast'],
];

/** The M7 endpoints: connections (owner), suggestions and requests (everyone with access). */
export class IntegrationsMock {
  readonly connections: ConnectionView[] = [];
  readonly accounts = new Map<number, AccountView[]>();
  readonly access = new Map<number, number[]>();
  suggestions: PlaybackSuggestionView[];
  readonly targets: RequestTarget[] = [
    { connectionId: 90, name: 'Seerr van Joris', linked: true, ownerId: 3 },
  ];
  /** The overlays' `servers`: films 1 and 2 and the second series are on Joris' Jellyfin. */
  readonly servers: Record<string, ServerCopy[]> = Object.fromEntries(
    [1, 2, 5002].map((id) => [
      String(id),
      [
        {
          connectionId: 91,
          connectionName: 'Jellyfin van Joris',
          kind: 'jellyfin',
          ownerId: 3,
          link: `https://media.voorbeeld.nl/web/#/details?id=${id}`,
        },
      ],
    ]),
  );
  /** The next `GET /connections/{id}` after this many polls reports a first webhook event. */
  eventAfter = 1;
  private polls = 0;
  private nextId = 10;

  constructor(private readonly people: UserRef[]) {
    this.suggestions = [
      this.suggestion(1, 3, 'De Stille Rivier', 'movie', []),
      this.suggestion(2, 5, 'Het Laatste Licht', 'movie', []),
      this.suggestion(3, 5001, 'Lantern Precinct', 'show', [
        { id: 50010101, season: 1, number: 1, name: 'De val' },
        { id: 50010102, season: 1, number: 2, name: 'Nachtdienst' },
      ]),
    ];
  }

  dispatch(
    method: string,
    path: string,
    body: Record<string, unknown>,
    query: URLSearchParams,
  ): Result {
    let m: RegExpMatchArray | null;
    if (path === '/me/suggestions' && method === 'GET') return this.suggestions;
    if (path === '/me/suggestions/confirm' && method === 'POST') {
      const ids = (body['ids'] as number[]) ?? [];
      const confirmed = this.suggestions.filter((s) => ids.includes(s.id));
      this.suggestions = this.suggestions.filter((s) => !ids.includes(s.id));
      return { watches: confirmed.reduce((n, s) => n + Math.max(1, s.episodes.length), 0) };
    }
    if ((m = path.match(/^\/me\/suggestions\/(\d+)\/(confirm|dismiss)$/)) && method === 'POST') {
      const id = Number(m[1]);
      const s = this.suggestions.find((x) => x.id === id);
      this.suggestions = this.suggestions.filter((x) => x.id !== id);
      return m[2] === 'dismiss' ? undefined : { watches: Math.max(1, s?.episodes.length ?? 0) };
    }
    if (path === '/me/request-targets' && method === 'GET') return this.targets;
    if (path === '/requests' && method === 'POST') {
      return {
        connectionId: (body['connectionId'] as number) ?? 90,
        requestId: 77,
        status: 'pending',
      };
    }
    if (path === '/connections' && method === 'GET') return this.connections;
    if (path === '/connections/candidates' && method === 'GET') return this.people;
    if (path === '/connections/test' && method === 'POST') return this.test(body);
    if (path === '/connections' && method === 'POST') return this.create(body);
    if ((m = path.match(/^\/connections\/(\d+)(\/.*)?$/))) {
      const c = this.connections.find((x) => x.id === Number(m?.[1]));
      if (!c) return problem(404, 'not_found');
      return this.onConnection(c, method, m[2] ?? '', body, query);
    }
    return NOT_INTEGRATIONS;
  }

  private test(body: Record<string, unknown>): Result {
    const url = String(body['baseUrl'] ?? '');
    if (!url.startsWith('https://') || String(body['apiKey'] ?? '').length < 4) {
      return problem(400, 'connection_failed', 'Geen antwoord van de server.');
    }
    const kind = body['kind'] as ConnectionKind;
    return {
      name: kind === 'seerr' ? 'Seerr' : 'Mediaserver thuis',
      serverId: 'abc123',
      version: kind === 'seerr' ? '2.5.0' : '10.11.0',
    };
  }

  private create(body: Record<string, unknown>): Result {
    const id = this.nextId++;
    const kind = body['kind'] as ConnectionKind;
    const connection: ConnectionView = {
      id,
      kind,
      name: String(body['name']),
      baseUrl: String(body['baseUrl']),
      autoLog: false,
      createdAt: '2026-12-12T12:00:00Z',
      hasWebhook: kind !== 'seerr',
      libraryItems: 0,
      settings: {},
    };
    this.connections.push(connection);
    const [robin, fleur] = this.people;
    this.accounts.set(
      id,
      ACCOUNTS.map(([serverUserId, serverUserName]) => ({
        serverUserId,
        serverUserName,
        state: serverUserName === 'robin' ? 'confirmed' : 'suggested',
        user: serverUserName === 'robin' ? robin : serverUserName === 'fleur.w' ? fleur : null,
      })),
    );
    this.access.set(id, [robin.id]);
    this.polls = 0;
    return {
      connection,
      webhookUrl: kind === 'seerr' ? null : `https://lijstr.example/hooks/${kind}/c_${id}xk`,
    };
  }

  private onConnection(
    c: ConnectionView,
    method: string,
    rest: string,
    body: Record<string, unknown>,
    query: URLSearchParams,
  ): Result {
    let m: RegExpMatchArray | null;
    if (rest === '' && method === 'GET') {
      if (c.hasWebhook && !c.lastEventAt && ++this.polls > this.eventAfter) {
        c.lastEventAt = '2026-12-12T12:05:00Z';
      }
      return c;
    }
    if (rest === '' && method === 'PATCH') {
      for (const k of ['name', 'baseUrl', 'autoLog', 'settings'] as const) {
        if (body[k] !== undefined && body[k] !== null) Object.assign(c, { [k]: body[k] });
      }
      return c;
    }
    if (rest === '' && method === 'DELETE') {
      this.connections.splice(this.connections.indexOf(c), 1);
      return undefined;
    }
    if (rest === '/test' && method === 'POST') {
      c.lastOkAt = '2026-12-12T12:10:00Z';
      return { name: 'Mediaserver thuis', version: '10.11.0' };
    }
    if (rest === '/accounts' && method === 'GET') return this.accounts.get(c.id) ?? [];
    if ((m = rest.match(/^\/accounts\/([^/]+)$/)) && method === 'PUT') {
      const list = this.accounts.get(c.id) ?? [];
      const a = list.find((x) => x.serverUserId === decodeURIComponent(m?.[1] ?? ''));
      if (a) {
        a.state = body['state'] as AccountView['state'];
        const userId = body['userId'] as number | null | undefined;
        if (userId != null) a.user = this.people.find((p) => p.id === userId) ?? null;
        if (a.state === 'rejected') a.user = null;
      }
      return list;
    }
    if (rest === '/access' && method === 'GET') {
      return this.people.filter((p) => this.access.get(c.id)?.includes(p.id));
    }
    if (rest === '/access' && method === 'PUT') {
      this.access.set(c.id, (body['userIds'] as number[]) ?? []);
      return this.people.filter((p) => this.access.get(c.id)?.includes(p.id));
    }
    if (rest === '/webhook' && method === 'POST') {
      return { url: `https://lijstr.example/hooks/${c.kind}/c_${c.id}new` };
    }
    if (rest === '/sync' && method === 'POST') {
      c.libraryItems = 3412;
      c.lastSyncAt = '2026-12-12T12:20:00Z';
      return { items: 3412, removed: 3 };
    }
    if (rest === '/seerr-targets' && method === 'GET') {
      const show = query.get('show') === 'true';
      const target: SeerrTarget = {
        serverId: show ? 2 : 1,
        name: show ? 'Sonarr thuis' : 'Radarr thuis',
        is4k: false,
        isDefault: true,
        profiles: [
          { id: 4, name: 'HD-1080p' },
          { id: 5, name: 'Ultra-HD' },
        ],
        rootFolders: [show ? '/media/series' : '/media/films'],
      };
      return [target];
    }
    return NOT_INTEGRATIONS;
  }

  private suggestion(
    id: number,
    titleId: number,
    title: string,
    kind: 'movie' | 'show',
    episodes: PlaybackSuggestionView['episodes'],
  ): PlaybackSuggestionView {
    return {
      id,
      connectionName: 'Mediaserver thuis',
      createdAt: '2026-12-12T08:00:00Z',
      playedAt: ['2026-12-11T21:30:00Z'],
      episodes,
      title: {
        id: titleId,
        kind,
        displayTitle: title,
        originalTitle: title,
        tmdbId: 1000 + titleId,
        year: 2024,
      },
    };
  }
}
