import type { Page, Request, Route } from '@playwright/test';
import type {
  AdminUser,
  Comment,
  Group,
  Invite,
  InvitePreview,
  ListDetail,
  ListSummary,
  LogRequest,
  Me,
  MyTitle,
  OpenEntry,
  OutstandingView,
  Passkey,
  ImportHint,
  SessionInfo,
  TitleHit,
  UserRef,
} from '../src/app/core/api/models';
import { initialsOf } from '../src/app/shared/ui/avatar';
import {
  TMDB_FILMS,
  filmOverlay,
  filmSnapshot,
  localHit,
  myTitleOf,
  outstandingOf,
  profileFilmsOf,
  titleDetail,
  tmdbHit,
  watchlistOf,
} from './film-fixture';
import { AdminMock, NOT_ADMIN } from './admin-mock';
import { IntegrationsMock, NOT_INTEGRATIONS } from './integrations-mock';
import { NOT_NIGHT, NightsMock } from './night-mock';
import { NOT_SOCIAL, SocialMock } from './social-mock';
import { NOT_SERIES, SeriesMock } from './series-mock';
import { NOT_STATS, StatsMock } from './stats-mock';

// Fictional people only.
export const PING = { app: 'lijstr', version: '3.0.0-SNAPSHOT', time: '2026-12-12T10:00:00Z' };
export const PASSWORD = 'hunter22';

const OG: Group = {
  id: 1,
  slug: 'de-lijstr-og',
  name: 'De Lijstr OG',
  public: true,
  moviesEnabled: true,
  showsEnabled: true,
  members: [],
};

function adminUser(
  id: number,
  username: string,
  displayName: string,
  permissions: string[],
): AdminUser {
  return {
    id,
    username,
    displayName,
    email: `${username}@voorbeeld.nl`,
    permissions: permissions as AdminUser['permissions'],
    groups: [{ id: OG.id, slug: OG.slug, name: OG.name }],
    deactivated: false,
    createdAt: '2026-01-01T10:00:00Z',
    hasPassword: true,
    passkeyCount: 0,
  };
}

const ref = (u: AdminUser): UserRef => ({
  id: u.id,
  username: u.username,
  displayName: u.displayName,
  initials: initialsOf(u.displayName),
});

export interface LoggedRequest {
  method: string;
  path: string;
  body: unknown;
  headers: Record<string, string>;
  query: Record<string, string>;
}

interface MockList {
  id: number;
  name: string;
  description: string | null;
  /** Group slug for a group list, null for your own. */
  group: string | null;
  ownerId: number;
  items: { titleId: number; note: string | null; by: number }[];
}

type InviteState = InvitePreview | { reason: 'expired' | 'used' | 'revoked' | 'unknown' };

/**
 * In-memory stand-in for the Lijstr API, installed with page.route. Tests flip its state
 * (`me`, `sessionExpired`, invites…) and read `requests` to check what the app sent.
 */
export class MockApi {
  users: AdminUser[] = [
    adminUser(1, 'robin', 'Robin Vos', ['movies', 'shows', 'integrations', 'admin']),
    adminUser(2, 'fleur', 'Fleur de Wit', ['movies', 'shows']),
    adminUser(3, 'joris', 'Joris Bakker', ['movies']),
    adminUser(4, 'lotte', 'Lotte Smit', ['movies', 'shows']),
  ];
  groups: Group[] = [{ ...OG, members: this.users.slice(0, 3).map(ref) }];
  /** Groups with titles or lists left: `DELETE /admin/groups/{id}` refuses them. */
  groupsInUse = new Set<number>();
  invites: Invite[] = [
    {
      id: 1,
      url: 'http://localhost:4300/uitnodiging/oldtoken1',
      group: { id: 1, slug: OG.slug, name: OG.name },
      email: 'kim@voorbeeld.nl',
      forExistingUser: false,
      createdAt: '2026-12-08T10:00:00Z',
      expiresAt: '2026-12-22T10:00:00Z',
      status: 'pending',
    },
    {
      // a long address keeps the 390 px pass honest (it once widened the page)
      id: 2,
      url: 'http://localhost:4300/uitnodiging/oldtoken2',
      group: { id: 1, slug: OG.slug, name: OG.name },
      email: 'iemand.met.een.lange.naam@voorbeeld-domein.nl',
      forExistingUser: false,
      createdAt: '2026-12-09T10:00:00Z',
      expiresAt: '2026-12-23T10:00:00Z',
      status: 'pending',
    },
  ];
  passkeys: Passkey[] = [];
  inviteStates: Record<string, InviteState> = {
    welkom123: {
      group: { id: 1, slug: OG.slug, name: OG.name },
      email: 'sam@voorbeeld.nl',
      invitedBy: ref(this.users[0]),
      forExistingUser: false,
      expiresAt: '2026-12-26T10:00:00Z',
    },
    bestaand123: {
      group: { id: 1, slug: OG.slug, name: OG.name },
      invitedBy: ref(this.users[0]),
      forExistingUser: true,
      expiresAt: '2026-12-26T10:00:00Z',
    },
    verlopen123: { reason: 'expired' },
  };
  films = filmSnapshot(this.users.map(ref));
  series = new SeriesMock(this.users.map(ref));
  stats = new StatsMock(this.users.map(ref));
  /** Movie nights; give several contexts' mocks the same instance for one night together. */
  nights = new NightsMock(this.users.map(ref));
  /** The M9 admin sections. */
  admin = new AdminMock(this.users.map(ref));
  /** `POST /feedback` as received (multipart, parsed roughly). */
  feedback: { text: string; pageUrl: string; screenshot: boolean }[] = [];
  integrations = new IntegrationsMock(this.users.map(ref));
  social = new SocialMock(this.users.map(ref));
  pins: number[] = [];
  /** Your state per title once a test or a write touched it; else read from the snapshot. */
  myTitles = new Map<number, MyTitle>();
  offList = new Set<number>();
  failWrites = false;
  tmdbOff = false;
  /** TMDB id → our id for titles pulled in with ensure. */
  ensured = new Map<number, number>();
  comments: { titleId: number; onUser: number | null; comment: Comment }[] = [];
  private undos = new Map<string, MyTitle>();
  private nextId = 1000;
  private query = new URLSearchParams();

  lists: MockList[] = [
    {
      id: 1,
      name: 'Kerstfilms',
      description: 'Elk jaar in december.',
      group: OG.slug,
      ownerId: 1,
      items: [3, 5, 8, 13].map((titleId, i) => ({
        titleId,
        note: i === 0 ? 'Traditie sinds 2015' : null,
        by: i % 2 ? 2 : 1,
      })),
    },
    {
      id: 2,
      name: 'Mijn top 3',
      description: null,
      group: null,
      ownerId: 1,
      items: [21, 34, 55].map((titleId) => ({ titleId, note: null, by: 1 })),
    },
    {
      id: 3,
      name: 'Fleurs favorieten',
      description: null,
      group: null,
      ownerId: 2,
      items: [8].map((titleId) => ({ titleId, note: null, by: 2 })),
    },
  ];

  private listSummary(list: MockList): ListSummary {
    const owner = this.users.find((u) => u.id === list.ownerId) ?? this.users[0];
    const contributors = [...new Set(list.items.map((i) => i.by))]
      .map((id) => this.users.find((u) => u.id === id))
      .filter((u): u is AdminUser => !!u)
      .map(ref);
    return {
      id: list.id,
      name: list.name,
      slug: list.name.toLowerCase().replace(/\W+/g, '-'),
      description: list.description,
      owner: list.group ? { group: { id: 1, slug: OG.slug, name: OG.name } } : { user: ref(owner) },
      count: list.items.length,
      posters: [],
      contributors,
      updatedAt: '2026-12-10T10:00:00Z',
    };
  }

  private listDetail(list: MockList): ListDetail {
    const canEdit = !!list.group || list.ownerId === this.me?.id;
    return {
      list: this.listSummary(list),
      canEdit,
      items: list.items.map((i) => {
        const row = this.films.rows.find((r) => r.id === i.titleId);
        const by = this.users.find((u) => u.id === i.by);
        return {
          id: i.titleId,
          title: row?.title ?? `#${i.titleId}`,
          year: row?.year ?? null,
          poster: null,
          note: i.note,
          addedBy: by ? ref(by) : null,
          addedAt: '2026-12-01T10:00:00Z',
        };
      }),
    };
  }

  /** `GET /me/sessions`: this browser, a phone. */
  sessions: SessionInfo[] = [
    {
      id: 'a1b2c3d4e5f60718',
      current: true,
      createdAt: '2026-12-01T09:00:00Z',
      lastSeenAt: '2026-12-13T08:00:00Z',
      device: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Gecko/20100101 Firefox/133.0',
      rememberMe: true,
    },
    {
      id: '0f1e2d3c4b5a6978',
      current: false,
      createdAt: '2026-11-20T18:00:00Z',
      lastSeenAt: '2026-12-10T21:30:00Z',
      device:
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
      rememberMe: false,
    },
  ];

  /** Old-site hints ("In 2014: ++") per title, for the viewer, shown while unscored. */
  hints = new Map<number, ImportHint>();

  myTitle(titleId: number): MyTitle {
    const my = this.myTitles.get(titleId) ?? myTitleOf(this.films, titleId, this.me?.id ?? 0);
    const hint = this.hints.get(titleId);
    return hint && my.rating?.s == null ? { ...my, hint } : my;
  }

  /** Titles a media server saw the viewer play: Openstaand marks them `playback`. */
  playback = new Set<number>();

  /** Ontdek's Nieuw op NL-diensten, as the API would build it. */
  newOnProviders: TitleHit[] = [];

  /**
   * Openstaand as the backend adds to it: hints on noScore, `playback`, and the series others saw
   * that the viewer has no answer or progress on.
   */
  private withHints(view: OutstandingView): OutstandingView {
    const add = (e: OpenEntry) => ({
      ...e,
      ...(this.hints.has(e.id) ? { hint: this.hints.get(e.id) } : {}),
      playback: this.playback.has(e.id),
    });
    const viewer = this.me?.id ?? 0;
    const shows = this.series.world
      .filter((s) => !s.viewers.some((v) => v.user.id === viewer) && !s.answer)
      .map((s) => ({ s, seenBy: s.viewers.filter((v) => v.user.id !== viewer).length }))
      .filter((x) => x.seenBy > 0)
      .map((x) => add({ id: x.s.id, seenBy: x.seenBy, playback: false }));
    return {
      ...view,
      todo: view.todo.map(add),
      noScore: view.noScore.map(add),
      notSeen: view.notSeen.map(add),
      forYou: view.forYou.map(add),
      shows,
    };
  }
  resetTokens = new Set(['reset123']);
  credentialIds = new Set<string>();

  /** Milliseconds the full films snapshot waits, to see the `?head` first paint. */
  fullSnapshotDelay = 0;
  /** The logged-in account has no password, only passkeys. */
  passkeyOnly = false;
  /** Logged in within the last 10 minutes (needed for a passkey-only e-mail change). */
  freshLogin = true;
  me: Me | null = this.toMe(this.users[0]);
  sessionExpired = false;
  readonly requests: LoggedRequest[] = [];
  private requestHeaders: Record<string, string> = {};

  toMe(user: AdminUser): Me {
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      initials: initialsOf(user.displayName),
      email: user.email,
      uiLang: 'nl',
      profilePublic: true,
      permissions: user.permissions,
      groups: user.groups,
      hasPassword: !this.passkeyOnly,
      passkeyCount: this.passkeys.length,
      onboarding: 'existing',
      memberSince: '2014-03-01T00:00:00Z',
    };
  }

  /** `myLists` on a title or show: your lists and the group's, with whether it's on them. */
  private myListsFor(titleId: number) {
    return this.lists
      .filter((l) => l.ownerId === this.me?.id || l.group === OG.slug)
      .map((l) => ({
        id: l.id,
        name: l.name,
        group: l.group ? { id: OG.id, slug: OG.slug, name: OG.name } : null,
        onList: l.items.some((i) => i.titleId === titleId),
      }));
  }

  /** Sets `Me.onboarding` for the logged-in user (before `page.goto`). */
  onboarding(status: 'new' | 'existing' | 'done'): this {
    if (this.me) this.me = { ...this.me, onboarding: status };
    return this;
  }

  loginAs(username: string | null): this {
    const user = this.users.find((u) => u.username === username);
    this.me = user ? this.toMe(user) : null;
    return this;
  }

  requestsTo(method: string, path: string): LoggedRequest[] {
    return this.requests.filter((r) => r.method === method && r.path === path);
  }

  async install(page: Page): Promise<void> {
    await page.route('**/api/**', (route) => this.handle(route));
  }

  private async handle(route: Route): Promise<void> {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = request.method();
    const body = parseBody(request);
    const headers = await request.allHeaders();
    // set after the await, right before the synchronous dispatch: requests run in parallel
    this.query = url.searchParams;
    this.requestHeaders = headers;
    this.requests.push({
      method,
      path,
      body,
      headers,
      query: Object.fromEntries(url.searchParams),
    });

    const isAuthCall = path.startsWith('/auth/') || path === '/ping';
    if (this.sessionExpired && !isAuthCall) {
      return problem(route, 401, 'unauthenticated');
    }
    const result = this.dispatch(method, path, body as Record<string, unknown>);
    if (typeof result === 'function') {
      return result(route);
    }
    if (result === undefined) {
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: result });
  }

  private dispatch(
    method: string,
    path: string,
    body: Record<string, unknown>,
  ): unknown | ((route: Route) => Promise<void>) {
    const fail =
      (status: number, code: string, extra: object = {}) =>
      (route: Route) =>
        problem(route, status, code, extra);
    const needMe = () => (this.me ? null : fail(401, 'unauthenticated'));
    // form errors are 400s, like the backend's
    const checkLogin = () => {
      const user = this.users.find(
        (u) => u.username === body['login'] || u.email === body['login'],
      );
      if (!user || body['password'] !== PASSWORD) return fail(400, 'invalid_credentials');
      return user;
    };
    let m: RegExpMatchArray | null;

    if (path === '/ping') return PING;

    const series = this.series.dispatch(method, path, body, {
      meId: this.me?.id ?? null,
      pins: this.pins,
      ifNoneMatch: this.requestHeaders['if-none-match'],
      query: this.query,
      servers: this.integrations.servers,
    });
    // like the backend: a group's show list, a show, its seasons, episodes, comments and timeline
    // are public
    const publicSeries =
      method === 'GET' &&
      /^\/(groups\/[^/]+\/shows|shows\/\d+(\/seasons\/\d+)?|episodes\/\d+|titles\/\d+\/(comments|timeline))$/.test(
        path,
      );
    if (series !== NOT_SERIES) {
      // a show's own lists live here, like a film's (empty for a visitor)
      const show = method === 'GET' ? path.match(/^\/shows\/(\d+)$/) : null;
      if (show && series && typeof series === 'object') {
        return { ...series, myLists: this.me ? this.myListsFor(Number(show[1])) : [] };
      }
      return publicSeries ? series : (needMe() ?? series);
    }
    const stats = this.stats.dispatch(method, path, this.query);
    if (stats !== NOT_STATS) return needMe() ?? stats;
    const night = this.nights.dispatch(method, path, body, this.query, {
      user: this.me,
      guestToken: this.requestHeaders['x-guest-token'] ?? this.query.get('guest') ?? undefined,
    });
    if (night !== NOT_NIGHT) return night;
    const integrations = this.integrations.dispatch(method, path, body, this.query);
    if (integrations !== NOT_INTEGRATIONS) return needMe() ?? integrations;
    const social = this.social.dispatch(
      method,
      path,
      body,
      this.query,
      this.me?.id ?? null,
      this.pins,
    );
    if (social !== NOT_SOCIAL) return needMe() ?? social;

    if (method === 'POST' && path === '/auth/login') {
      const user = checkLogin();
      if (typeof user === 'function') return user;
      if (user.deactivated) return fail(400, 'account_deactivated');
      this.me = this.toMe(user);
      this.sessionExpired = false;
      return this.me;
    }
    if (method === 'POST' && path === '/auth/logout') {
      this.me = null;
      return undefined;
    }
    if (method === 'POST' && path === '/auth/password-reset') {
      return (route: Route) => route.fulfill({ status: 202 });
    }
    if (method === 'POST' && path === '/auth/password-reset/confirm') {
      if (!this.resetTokens.has(String(body['token']))) return fail(400, 'token_invalid');
      this.resetTokens.delete(String(body['token']));
      this.me = this.toMe(this.users[1]);
      return this.me;
    }

    // WebAuthn ceremonies (Spring Security formats)
    if (method === 'POST' && path === '/auth/webauthn/register/options') {
      return (
        needMe() ?? {
          challenge: b64url('register-challenge'),
          rp: { id: 'localhost', name: 'Lijstr' },
          user: {
            id: b64url(String(this.me?.id)),
            name: this.me?.username,
            displayName: this.me?.displayName,
          },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
          authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
          attestation: 'none',
          timeout: 60000,
        }
      );
    }
    if (method === 'POST' && path === '/auth/webauthn/register') {
      const credential =
        (body['publicKey'] as { credential: { id: string }; label: string }) ?? null;
      if (!this.me || !credential) return fail(400, 'validation_failed');
      this.credentialIds.add(credential.credential.id);
      this.passkeys.push({
        id: this.passkeys.length + 1,
        name: credential.label,
        createdAt: '2026-12-12T10:00:00Z',
      });
      return { success: true };
    }
    if (method === 'POST' && path === '/auth/webauthn/authenticate/options') {
      return {
        challenge: b64url('login-challenge'),
        rpId: 'localhost',
        userVerification: 'preferred',
        allowCredentials: [],
      };
    }
    if (method === 'POST' && path === '/auth/webauthn/login') {
      if (!this.credentialIds.has(String(body['id']))) return fail(400, 'invalid_credentials');
      this.me = this.toMe(this.users[0]);
      this.sessionExpired = false;
      this.freshLogin = true;
      return this.me;
    }

    if (path === '/feedback' && method === 'POST') {
      const missing = needMe();
      if (missing) return missing;
      const form = String(body ?? '');
      const field = (name: string) =>
        form.match(
          new RegExp(
            `name="${name}"(?:; filename="[^"]*")?\\r\\n(?:[^\\r]+\\r\\n)*\\r\\n([\\s\\S]*?)\\r\\n--`,
          ),
        )?.[1];
      this.feedback.push({
        text: field('text') ?? '',
        pageUrl: field('pageUrl') ?? '',
        screenshot: /name="screenshot"; filename=/.test(form),
      });
      return { id: this.feedback.length };
    }
    if (path === '/me/onboarding/done' && method === 'POST') {
      const missing = needMe();
      if (missing) return missing;
      this.onboarding('done');
      return this.me;
    }
    if (path === '/me' && method === 'GET') return needMe() ?? this.me;
    if (path === '/me' && method === 'PATCH') {
      if (!this.me) return fail(401, 'unauthenticated');
      if (body['email'] && body['email'] !== this.me.email) {
        if (this.me.hasPassword && body['currentPassword'] !== PASSWORD) {
          return fail(400, 'invalid_credentials');
        }
        if (!this.me.hasPassword && !this.freshLogin) return fail(403, 'reauth_required');
      }
      if (
        body['email'] &&
        this.users.some((u) => u.email === body['email'] && u.id !== this.me?.id)
      ) {
        return fail(409, 'email_taken');
      }
      const changes = { ...body };
      delete changes['currentPassword'];
      // like the backend: empty = back to the automatic initials / colour
      if (changes['initials'] === '') changes['initials'] = initialsOf(this.me.displayName);
      else if (typeof changes['initials'] === 'string')
        changes['initials'] = (changes['initials'] as string).toUpperCase();
      if (changes['color'] === '') changes['color'] = null;
      this.me = { ...this.me, ...changes };
      return this.me;
    }
    if (path === '/me/sessions' && method === 'GET') return needMe() ?? this.sessions;
    if ((m = path.match(/^\/me\/sessions\/(\w+)$/)) && method === 'DELETE') {
      const id = m[1];
      if (!this.sessions.some((s) => s.id === id)) return fail(404, 'not_found');
      this.sessions = this.sessions.filter((s) => s.id !== id);
      return undefined;
    }
    if (path === '/me/password' && method === 'POST') {
      if (body['currentPassword'] !== PASSWORD) return fail(400, 'invalid_credentials');
      return undefined;
    }
    if (path === '/me/passkeys' && method === 'GET') return needMe() ?? this.passkeys;
    if ((m = path.match(/^\/me\/passkeys\/(\d+)$/))) {
      const id = Number(m[1]);
      if (method === 'DELETE') {
        this.passkeys = this.passkeys.filter((p) => p.id !== id);
        return undefined;
      }
      const passkey = this.passkeys.find((p) => p.id === id);
      if (passkey) passkey.name = String(body['name']);
      return passkey;
    }

    if ((m = path.match(/^\/invites\/([^/]+)(\/accept(-existing)?)?$/))) {
      const state = this.inviteStates[m[1]];
      if (!state || 'reason' in state) {
        return fail(400, 'invite_invalid', { reason: state ? state.reason : 'unknown' });
      }
      if (!m[2]) return state;
      if (m[3]) {
        // logged out: the invite checks login + password itself
        if (!this.me && body?.['login']) {
          const user = checkLogin();
          if (typeof user === 'function') return user;
          // only an admin brings a deactivated account back
          if (user.deactivated) return fail(400, 'account_deactivated');
          this.me = this.toMe(user);
        }
        return needMe() ?? this.me;
      }
      if (state.forExistingUser) {
        return fail(400, 'invite_invalid', { reason: 'existing_only' });
      }
      if (this.users.some((u) => u.username === body['username'])) {
        return (route: Route) =>
          problem(route, 400, 'validation_failed', {
            fieldErrors: [{ field: 'username', code: 'username_taken', message: 'Taken' }],
          });
      }
      const user = adminUser(
        this.users.length + 1,
        String(body['username']),
        String(body['displayName']),
        ['movies'],
      );
      user.email = String(body['email']);
      this.users.push(user);
      this.me = this.toMe(user);
      // a brand-new account
      this.onboarding('new');
      return this.me;
    }

    if ((m = path.match(/^\/groups\/([^/]+)\/films$/))) {
      const head = Number(this.query.get('head') ?? 0);
      if (head > 0) {
        // most recently active rows only, no ETag; slow the full one with `fullSnapshotDelay`
        const rows = [...this.films.rows]
          .sort(
            (a, b) =>
              b.activity.localeCompare(a.activity) ||
              b.addedAt.localeCompare(a.addedAt) ||
              b.id - a.id,
          )
          .slice(0, head);
        return { ...this.films, rows };
      }
      const etag = `W/"films-${this.films.version}"`;
      if (this.fullSnapshotDelay) {
        const wait = this.fullSnapshotDelay;
        return async (route: Route) => {
          await new Promise((resolve) => setTimeout(resolve, wait));
          await route.fulfill({ json: this.films, headers: { ETag: etag } });
        };
      }
      if (this.requestHeaders['if-none-match'] === etag) {
        return (route: Route) => route.fulfill({ status: 304, headers: { ETag: etag } });
      }
      return (route: Route) => route.fulfill({ json: this.films, headers: { ETag: etag } });
    }
    if ((m = path.match(/^\/groups\/([^/]+)\/films\/me$/))) {
      return (
        needMe() ?? {
          ...filmOverlay(this.films, this.me?.id ?? 0, this.pins),
          servers: this.integrations.servers,
        }
      );
    }
    if ((m = path.match(/^\/titles\/(\d+)\/me$/)) && method === 'GET') {
      return needMe() ?? this.myTitle(Number(m[1]));
    }
    if ((m = path.match(/^\/titles\/(\d+)$/)) && method === 'GET') {
      const id = Number(m[1]);
      const detail = titleDetail(
        this.films,
        id,
        this.me?.id ?? 0,
        this.myTitle(id),
        !this.offList.has(id),
      );
      // public: a visitor gets it too (a public group's list), without lists of their own
      if (!detail) return fail(404, 'not_found');
      return { ...detail, myLists: this.me ? this.myListsFor(id) : [] };
    }
    if ((m = path.match(/^\/titles\/(\d+)\/comments$/))) {
      const id = Number(m[1]);
      if (method === 'POST') {
        const comment: Comment = {
          id: this.nextId++,
          author: ref(this.users.find((u) => u.id === this.me?.id) ?? this.users[0]),
          bodyMd: body['bodyMd'] as string,
          spoiler: !!body['spoiler'],
          visibility: (body['visibility'] as string | undefined) ?? 'public',
          parentId: (body['parentId'] as number | null) ?? null,
          createdAt: new Date().toISOString(),
          deleted: false,
          hidden: false,
          reactions: [],
          // `@username` of group members become mentions
          mentions: this.users
            .filter((u) => String(body['bodyMd']).includes(`@${u.username}`))
            .map(ref),
        };
        this.comments.push({
          titleId: id,
          onUser: (body['onUser'] as number | null) ?? null,
          comment,
        });
        return comment;
      }
      const on = this.query.get('on');
      const onUser = on ? Number(on) : null;
      return this.comments
        .filter((c) => c.titleId === id && c.onUser === onUser)
        .map((c) => c.comment);
    }
    if ((m = path.match(/^\/titles\/(\d+)\/timeline$/))) {
      return [
        { at: '2026-12-01T20:00:00Z', kind: 'rating', user: 2, s: 7.5 },
        { at: '2026-11-02T20:00:00Z', kind: 'added', user: 1 },
      ];
    }
    if ((m = path.match(/^\/titles\/(\d+)\/state$/)) && method === 'PUT') {
      if (this.failWrites) return fail(500, 'internal_error');
      const id = Number(m[1]);
      const before = this.myTitle(id);
      const token = `undo-${this.nextId++}`;
      this.undos.set(token, before);
      const after: MyTitle = { ...before, ...body } as MyTitle;
      this.myTitles.set(id, after);
      return { ...after, undo: token };
    }
    if ((m = path.match(/^\/titles\/(\d+)\/log$/)) && method === 'POST') {
      if (this.failWrites) return fail(500, 'internal_error');
      const id = Number(m[1]);
      const before = this.myTitle(id);
      const req = body as unknown as LogRequest;
      const now = new Date().toISOString();
      const watch = req.watch
        ? [
            ...before.watches,
            {
              id: this.nextId++,
              at: req.watch.at ?? null,
              precision: req.watch.precision,
              partial: !!req.watch.partial,
              whereKind: req.watch.whereKind ?? null,
              with: [],
            },
          ]
        : before.watches;
      const rating =
        req.mode === 'unchanged' || !req.rating
          ? before.rating
          : {
              id: req.mode === 'edit' && before.rating ? before.rating.id : this.nextId++,
              s: req.rating.s ?? null,
              review: req.rating.review ?? null,
              spoiler: !!req.rating.spoiler,
              visibility: req.rating.visibility ?? 'public',
              at: now,
            };
      const earlier =
        req.mode === 'new' && before.rating
          ? [
              {
                id: before.rating.id,
                s: before.rating.s,
                review: before.rating.review,
                at: before.rating.at,
                supersededAt: now,
              },
              ...before.earlier,
            ]
          : before.earlier;
      const seen = watch.some((w) => !w.partial) || rating?.s != null;
      const after: MyTitle = {
        ...before,
        a: seen ? 'yes' : before.a,
        w: req.watch && !req.watch.partial ? false : before.w,
        rating,
        earlier,
        watches: watch,
      };
      const token = `undo-${this.nextId++}`;
      this.undos.set(token, before);
      this.myTitles.set(id, after);
      return { ...after, undo: token };
    }
    if ((m = path.match(/^\/undo\/([^/]+)$/)) && method === 'POST') {
      const before = this.undos.get(m[1]);
      if (!before) return fail(400, 'token_invalid');
      this.undos.delete(m[1]);
      this.myTitles.set(before.titleId, before);
      return before;
    }
    if ((m = path.match(/^\/groups\/([^/]+)\/titles\/(\d+)$/))) {
      const id = Number(m[2]);
      if (method === 'POST') this.offList.delete(id);
      else this.offList.add(id);
      return undefined;
    }
    if (path === '/lists' && method === 'GET') {
      return (
        needMe() ?? {
          mine: this.lists
            .filter((l) => !l.group && l.ownerId === this.me?.id)
            .map((l) => this.listSummary(l)),
          groups: this.lists.filter((l) => l.group).map((l) => this.listSummary(l)),
        }
      );
    }
    if (path === '/lists' && method === 'POST') {
      const list: MockList = {
        id: this.nextId++,
        name: body['name'] as string,
        description: (body['description'] as string | null) ?? null,
        group: (body['group'] as string | null) ?? null,
        ownerId: this.me?.id ?? 1,
        items: [],
      };
      this.lists.push(list);
      return this.listDetail(list);
    }
    if ((m = path.match(/^\/lists\/(\d+)(\/.*)?$/))) {
      const list = this.lists.find((l) => l.id === Number(m![1]));
      if (!list) return fail(404, 'not_found');
      const rest = m[2] ?? '';
      if (rest === '' && method === 'GET') return this.listDetail(list);
      if (rest === '' && method === 'PATCH') {
        if (typeof body['name'] === 'string') list.name = body['name'];
        if ('description' in body)
          list.description = (body['description'] as string | null) ?? null;
        return this.listDetail(list);
      }
      if (rest === '' && method === 'DELETE') {
        this.lists = this.lists.filter((l) => l !== list);
        return undefined;
      }
      if (rest === '/items' && method === 'POST') {
        list.items.push({
          titleId: body['titleId'] as number,
          note: (body['note'] as string) ?? null,
          by: this.me?.id ?? 1,
        });
        return this.listDetail(list);
      }
      const item = rest.match(/^\/items\/(\d+)$/);
      if (item && method === 'PATCH') {
        const it = list.items.find((i) => i.titleId === Number(item[1]));
        if (it) it.note = (body['note'] as string | null) ?? null;
        return this.listDetail(list);
      }
      if (item && method === 'DELETE') {
        list.items = list.items.filter((i) => i.titleId !== Number(item[1]));
        return this.listDetail(list);
      }
      if (rest === '/order' && method === 'PUT') {
        const order = body['titleIds'] as number[];
        list.items.sort((a, b) => order.indexOf(a.titleId) - order.indexOf(b.titleId));
        return this.listDetail(list);
      }
    }
    if (path === '/search') {
      const q = (this.query.get('q') ?? '').toLowerCase();
      const viewer = this.me?.id ?? 0;
      return {
        local: this.films.rows
          .filter((r) => r.title.toLowerCase().includes(q))
          .slice(0, 20)
          .map((r) => localHit(r, viewer, !this.offList.has(r.id))),
        tmdb: TMDB_FILMS.filter(
          (f) => f.title.toLowerCase().includes(q) && !this.ensured.has(f.tmdbId),
        ).map(tmdbHit),
      };
    }
    if (path === '/titles/ensure' && method === 'POST') {
      const tmdbId = body['tmdbId'] as number;
      const film = TMDB_FILMS.find((f) => f.tmdbId === tmdbId);
      if (!film) return fail(404, 'not_found');
      let id = this.ensured.get(tmdbId);
      if (!id) {
        id = 50_000 + tmdbId;
        this.ensured.set(tmdbId, id);
        this.offList.add(id);
        this.films.rows.push({
          id,
          title: film.title,
          year: film.year,
          genres: [],
          providers: [],
          people: [],
          addedAt: '2026-12-12T10:00:00Z',
          groupN: 0,
          comments: 0,
          ops: [],
        });
      }
      return { id };
    }
    if ((m = path.match(/^\/users\/([^/]+)\/films$/))) {
      const user = this.films.members.find((u) => u.username === m![1]);
      if (!user) return fail(404, 'not_found');
      const view = profileFilmsOf(this.films, user.id, user.id === this.me?.id);
      // M5: "82% eens met jou" on someone else's profile
      const match = user.id === this.me?.id ? null : { pct: 82, n: 312 };
      return needMe() ?? { ...view, user: { ...view.user, match } };
    }
    if ((m = path.match(/^\/people\/(\d+)$/))) {
      if (this.tmdbOff) return fail(503, 'service_unavailable', { reason: 'tmdb_off' });
      if (m[1] !== '1001') return fail(404, 'not_found');
      const viewer = this.me?.id ?? 0;
      const directed = this.films.rows.filter((r) => r.people.includes(1001)).slice(0, 5);
      return {
        tmdbId: 1001,
        name: 'Ada Regisseur',
        profile: null,
        bio: 'Een verzonnen regisseur voor de tests, met een lange carrière vol verzonnen films.',
        credits: [
          ...directed.map((r) => ({
            title: localHit(r, viewer, !this.offList.has(r.id)),
            role: 'crew',
            job: 'Director',
          })),
          // the same title as writer too: merges into one line
          { title: localHit(directed[0], viewer, true), role: 'crew', job: 'Writer' },
          ...TMDB_FILMS.slice(0, 2).map((f) => ({
            title: tmdbHit(f),
            role: 'crew',
            job: 'Director',
          })),
          // combined credits: a series of the group's too
          ...this.series.world.slice(0, 1).map((s) => ({
            title: {
              id: s.id,
              kind: 'show',
              title: s.title,
              year: s.year,
              poster: null,
              onGroupLists: [1],
              mine: null,
            },
            role: 'crew',
            job: 'Director',
          })),
        ],
      };
    }
    // Nieuw op NL-diensten comes from our own catalog, TMDB off or not
    if (/^\/discover\/(films|shows)$/.test(path) && this.query.get('shelf') === 'providers') {
      const kind = path.endsWith('films') ? 'movie' : 'show';
      return this.newOnProviders.filter((h) => h.kind === kind);
    }
    if (path === '/discover/films' && this.tmdbOff) {
      return fail(503, 'service_unavailable', { reason: 'tmdb_off' });
    }
    if (path === '/discover/films') {
      const viewer = this.me?.id ?? 0;
      const shelf = this.query.get('shelf') ?? 'trending';
      const local = this.films.rows
        .slice(shelf === 'trending' ? 0 : 20, shelf === 'trending' ? 12 : 26)
        .map((r) => localHit(r, viewer, !this.offList.has(r.id)));
      const tmdb = TMDB_FILMS.filter((f) => !this.ensured.has(f.tmdbId)).map(tmdbHit);
      return shelf === 'top' ? local : [...tmdb, ...local];
    }
    if (path === '/me/dashboard/films') {
      const open = outstandingOf(this.films, this.me?.id ?? 0);
      const overlay = filmOverlay(this.films, this.me?.id ?? 0, this.pins);
      return (
        needMe() ?? [
          {
            group: { id: 1, slug: OG.slug, name: OG.name },
            open: {
              todo: open.todo.length,
              forYou: open.forYou.length,
              noScore: open.noScore.length,
              notSeen: open.notSeen.length,
            },
            filled: overlay.filled,
          },
        ]
      );
    }
    if (path === '/me/watchlist') {
      return needMe() ?? watchlistOf(this.films, this.me?.id ?? 0, this.myTitles);
    }
    if (path.match(/^\/groups\/([^/]+)\/outstanding$/)) {
      return needMe() ?? this.withHints(outstandingOf(this.films, this.me?.id ?? 0));
    }
    if (path === '/me/reviewer-pins' && method === 'PUT') {
      this.pins = (body['userIds'] as number[]) ?? [];
      return this.pins;
    }
    if ((m = path.match(/^\/groups\/([^/]+)$/))) {
      const group = this.groups.find((g) => g.slug === m?.[1] && (g.public || this.me));
      return group ?? fail(404, 'not_found');
    }
    if ((m = path.match(/^\/groups\/([^/]+)\/counts$/))) {
      const group = this.groups.find((g) => g.slug === m?.[1] && (g.public || this.me));
      if (!group) return fail(404, 'not_found');
      return {
        members: group.members.length,
        films: this.films.rows.length,
        filmsScored: this.films.rows.filter((r) => r.groupN > 0).length,
        shows: this.series.world.length,
      };
    }

    if (path.startsWith('/admin/')) {
      if (!this.me?.permissions.includes('admin')) return fail(403, 'forbidden');
      if (path === '/admin/users' && method === 'GET') return this.users;
      if ((m = path.match(/^\/admin\/users\/(\d+)$/))) {
        const user = this.users.find((u) => u.id === Number(m?.[1]));
        if (!user) return fail(404, 'not_found');
        Object.assign(user, body);
        return user;
      }
      if (path === '/admin/invites' && method === 'GET') return this.invites;
      if (path === '/admin/invites' && method === 'POST') {
        const group = this.groups.find((g) => g.id === body['groupId']);
        const invite: Invite = {
          id: this.invites.length + 1,
          url: `http://localhost:4300/uitnodiging/nieuw${this.invites.length + 1}`,
          group: group ? { id: group.id, slug: group.slug, name: group.name } : null,
          email: (body['email'] as string | undefined) ?? null,
          forExistingUser: body['forExistingUser'] === true,
          createdAt: '2026-12-12T10:00:00Z',
          expiresAt: '2026-12-26T10:00:00Z',
          status: 'pending',
        };
        this.invites.unshift(invite);
        return invite;
      }
      if ((m = path.match(/^\/admin\/invites\/(\d+)\/(revoke|resend)$/))) {
        const invite = this.invites.find((i) => i.id === Number(m?.[1]));
        if (invite && m[2] === 'revoke') invite.status = 'revoked';
        return invite;
      }
      if (path === '/admin/groups' && method === 'GET') return this.groups;
      if (path === '/admin/groups' && method === 'POST') {
        const group = { ...(body as unknown as Group), id: this.groups.length + 1, members: [] };
        this.groups.push(group);
        return group;
      }
      if ((m = path.match(/^\/admin\/groups\/(\d+)(\/members\/(\d+))?$/))) {
        const group = this.groups.find((g) => g.id === Number(m?.[1]));
        if (!group) return fail(404, 'not_found');
        if (m[2]) {
          const userId = Number(m[3]);
          group.members =
            method === 'PUT'
              ? [...group.members, ref(this.users.find((u) => u.id === userId) as AdminUser)]
              : group.members.filter((u) => u.id !== userId);
        } else if (method === 'DELETE') {
          // like the backend: only an empty group; `groupsInUse` plays "titles left on it"
          if (group.members.length || this.groupsInUse.has(group.id)) {
            return fail(409, 'conflict', { reason: 'group_not_empty' });
          }
          this.groups = this.groups.filter((g) => g.id !== group.id);
          return undefined;
        } else {
          Object.assign(group, body);
        }
        return group;
      }
      const admin = this.admin.dispatch(method, path, body, this.query, this.me.id);
      if (admin !== NOT_ADMIN) return admin;
    }

    // the author's or an admin's members-only switch; recorded, the page flips it locally
    if (method === 'PUT' && /^\/(ratings|comments)\/\d+\/visibility$/.test(path)) {
      return undefined;
    }

    return fail(404, 'not_found');
  }
}

function parseBody(request: Request): unknown {
  try {
    return request.postDataJSON();
  } catch {
    return request.postData();
  }
}

function b64url(text: string): string {
  return Buffer.from(text).toString('base64url');
}

function problem(
  route: Route,
  status: number,
  errorCode: string,
  extra: object = {},
): Promise<void> {
  return route.fulfill({
    status,
    contentType: 'application/problem+json',
    body: JSON.stringify({
      type: `https://lijstr.nl/errors/${errorCode}`,
      title: errorCode,
      status,
      errorCode,
      ...extra,
    }),
  });
}
