import type { Page, Request, Route } from '@playwright/test';
import type {
  AdminUser,
  Comment,
  Group,
  Invite,
  InvitePreview,
  LogRequest,
  Me,
  MyTitle,
  Passkey,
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
  titleDetail,
  tmdbHit,
  watchlistOf,
} from './film-fixture';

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

  myTitle(titleId: number): MyTitle {
    return this.myTitles.get(titleId) ?? myTitleOf(this.films, titleId, this.me?.id ?? 0);
  }
  resetTokens = new Set(['reset123']);
  credentialIds = new Set<string>();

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
      hasPassword: true,
      passkeyCount: this.passkeys.length,
    };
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
    this.requests.push({ method, path, body, headers });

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
      return this.me;
    }

    if (path === '/me' && method === 'GET') return needMe() ?? this.me;
    if (path === '/me' && method === 'PATCH') {
      if (!this.me) return fail(401, 'unauthenticated');
      if (
        body['email'] &&
        this.users.some((u) => u.email === body['email'] && u.id !== this.me?.id)
      ) {
        return fail(409, 'email_taken');
      }
      this.me = { ...this.me, ...body };
      return this.me;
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
          user.deactivated = false;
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
      return this.me;
    }

    if ((m = path.match(/^\/groups\/([^/]+)\/films$/))) {
      const etag = `W/"films-${this.films.version}"`;
      if (this.requestHeaders['if-none-match'] === etag) {
        return (route: Route) => route.fulfill({ status: 304, headers: { ETag: etag } });
      }
      return (route: Route) => route.fulfill({ json: this.films, headers: { ETag: etag } });
    }
    if ((m = path.match(/^\/groups\/([^/]+)\/films\/me$/))) {
      return needMe() ?? filmOverlay(this.films, this.me?.id ?? 0, this.pins);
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
      return needMe() ?? detail ?? fail(404, 'not_found');
    }
    if ((m = path.match(/^\/titles\/(\d+)\/comments$/))) {
      const id = Number(m[1]);
      if (method === 'POST') {
        const comment: Comment = {
          id: this.nextId++,
          author: ref(this.users.find((u) => u.id === this.me?.id) ?? this.users[0]),
          bodyMd: body['bodyMd'] as string,
          spoiler: !!body['spoiler'],
          visibility: 'group',
          parentId: (body['parentId'] as number | null) ?? null,
          createdAt: new Date().toISOString(),
          deleted: false,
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
    if (path === '/me/watchlist') {
      return needMe() ?? watchlistOf(this.films, this.me?.id ?? 0, this.myTitles);
    }
    if (path.match(/^\/groups\/([^/]+)\/outstanding$/)) {
      return needMe() ?? outstandingOf(this.films, this.me?.id ?? 0);
    }
    if (path === '/me/reviewer-pins' && method === 'PUT') {
      this.pins = (body['userIds'] as number[]) ?? [];
      return this.pins;
    }
    if ((m = path.match(/^\/groups\/([^/]+)$/))) {
      const group = this.groups.find((g) => g.slug === m?.[1] && (g.public || this.me));
      return group ?? fail(404, 'not_found');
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
        } else {
          Object.assign(group, body);
        }
        return group;
      }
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
