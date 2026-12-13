import type { Route } from '@playwright/test';
import type {
  Almost,
  Answers,
  FilmCard,
  Night,
  NightMember,
  NightStatus,
  TogetherResponse,
  UserRef,
} from '../src/app/core/api/models';

export const NOT_NIGHT = Symbol('not-night');

export interface Caller {
  user: UserRef | null;
  guestToken: string | undefined;
}

// fictional films only
const CARDS: FilmCard[] = [
  'Harbour Lights',
  'The Glass Orchard',
  'Quiet Hours',
  'Salt Dunes',
  'Northbound',
  'Paper Kites',
  'Low Tide',
  'Old Pier',
  'Copper Moon',
  'The Long Field',
  'Winter Ferry',
  'Second Signal',
].map((title, i) => ({
  id: 801 + i,
  title,
  year: 2010 + (i % 15),
  runtime: 90 + ((i * 7) % 50),
  genres: i % 2 ? ['Drama'] : ['Comedy', 'Drama'],
  imdb: 6 + ((i * 3) % 30) / 10,
  poster: null,
}));

/** Swipes before "bijna" shows (the API's ~30). */
export const ALMOST_FROM = 30;

interface MockNight {
  id: number;
  code: string;
  status: NightStatus;
  hostId: number;
  members: (NightMember & { token?: string })[];
  answers: Map<number, Answers>;
  votes: Map<number, Map<number, boolean>>;
  chosenTitleId: number | null;
  logged: Set<number>;
}

const STRICT_SEEN = ['new', 'good', 'any'] as const;
const LENGTHS = ['short', 'normal', 'long'] as const;

/**
 * The movie night endpoints over a shared in-memory world: give several `MockApi`s (one per
 * browser context, each logged in as someone else) the same instance. The stream answers with the
 * current night and a short `retry`, so EventSource reconnects quickly: live enough for tests.
 */
export class NightsMock {
  nights = new Map<string, MockNight>();
  /** Every `POST …/log`, by user id. */
  readonly logs: number[] = [];
  private nextId = 1;
  private readonly userRefs: Map<number, UserRef>;

  constructor(people: UserRef[]) {
    this.userRefs = new Map(people.map((u) => [u.id, u]));
  }

  dispatch(
    method: string,
    path: string,
    body: Record<string, unknown>,
    query: URLSearchParams,
    caller: Caller,
  ): unknown {
    if (path === '/together' && method === 'GET') return this.together(caller, query);
    if (path === '/movie-nights' && method === 'POST') {
      if (!caller.user) return fail(401, 'unauthenticated');
      return this.view(this.create(caller.user), caller);
    }
    const m = path.match(/^\/movie-nights\/([^/]+)(\/.*)?$/);
    if (!m) return NOT_NIGHT;
    const night = this.nights.get(m[1].toUpperCase().replace(/\s+/, '-'));
    if (!night) return fail(404, 'not_found');
    const rest = m[2] ?? '';
    const me = this.memberOf(night, caller);

    // like the backend: only members see the night ("404 = not in it")
    if (rest === '' && method === 'GET')
      return me ? this.view(night, caller) : fail(404, 'not_found');
    if (rest === '/join' && method === 'POST') {
      if (!caller.user) return fail(401, 'unauthenticated');
      if (night.status === 'done') return fail(409, 'conflict');
      if (!me) this.add(night, { userId: caller.user.id, name: caller.user.displayName });
      return this.view(night, caller);
    }
    if (rest === '/guests' && method === 'POST') {
      const member = this.add(night, { userId: null, name: String(body['name']) });
      member.token = `guest-${night.id}-${member.id}`;
      return {
        token: member.token,
        night: this.view(night, { user: null, guestToken: member.token }),
      };
    }
    if (!me) return fail(404, 'not_found');
    if (rest === '/stream' && method === 'GET') {
      const data = JSON.stringify(this.view(night, caller));
      return (route: Route) =>
        route.fulfill({
          status: 200,
          headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' },
          body: `retry: 300\nevent: night\ndata: ${data}\n\n`,
        });
    }
    if (rest === '/leave' && method === 'POST') {
      night.members = night.members.filter((x) => x !== me);
      return undefined;
    }
    if (rest === '/answers' && method === 'PUT') {
      night.answers.set(me.id, body as unknown as Answers);
      me.answered = true;
      return undefined;
    }
    if (rest === '/deck' && method === 'GET') {
      const from = Number(query.get('from') ?? 0);
      const size = Number(query.get('size') ?? 20);
      const slice = CARDS.slice(from, from + size);
      return {
        cards: slice.map((c, i) => ({ position: from + i, titleId: c.id })),
        titles: Object.fromEntries(slice.map((c) => [c.id, c])),
        more: from + size < CARDS.length,
      };
    }
    const vote = rest.match(/^\/votes\/(\d+)$/);
    if (vote && method === 'PUT') {
      const titleId = Number(vote[1]);
      const votes = night.votes.get(titleId) ?? new Map<number, boolean>();
      votes.set(me.id, !!body['yes']);
      night.votes.set(titleId, votes);
      me.swiped += 1;
      return { match: this.isMatch(night, titleId) };
    }
    if (rest === '/log' && method === 'POST') {
      if (!caller.user || night.chosenTitleId === null) return fail(409, 'conflict');
      if (night.logged.has(me.id)) return fail(409, 'conflict');
      night.logged.add(me.id);
      this.logs.push(caller.user.id);
      return undefined;
    }
    // host only from here
    if (!me.host) return fail(403, 'forbidden');
    if (rest === '/questions' && method === 'POST') night.status = 'questions';
    else if (rest === '/start' && method === 'POST') night.status = 'swiping';
    else if (rest === '/pick' && method === 'POST') {
      night.chosenTitleId = Number(body['titleId']);
      night.status = 'done';
    } else if (rest === '/end' && method === 'POST') night.status = 'done';
    else return NOT_NIGHT;
    return this.view(night, caller);
  }

  private create(user: UserRef): MockNight {
    const id = this.nextId++;
    const night: MockNight = {
      id,
      code: id === 1 ? 'KAAS-42' : `KAAS-${40 + id}`,
      status: 'lobby',
      hostId: user.id,
      members: [],
      answers: new Map(),
      votes: new Map(),
      chosenTitleId: null,
      logged: new Set(),
    };
    this.add(night, { userId: user.id, name: user.displayName }).host = true;
    this.nights.set(night.code, night);
    return night;
  }

  private add(night: MockNight, who: { userId: number | null; name: string }) {
    const member = {
      id: night.members.length + 1 + 100 * night.id,
      userId: who.userId,
      name: who.name,
      host: false,
      answered: false,
      swiped: 0,
      online: true,
    };
    night.members.push(member);
    return member;
  }

  private memberOf(night: MockNight, caller: Caller) {
    if (caller.guestToken) return night.members.find((x) => x.token === caller.guestToken) ?? null;
    return caller.user ? (night.members.find((x) => x.userId === caller.user?.id) ?? null) : null;
  }

  private isMatch(night: MockNight, titleId: number): boolean {
    const votes = night.votes.get(titleId);
    return !!votes && night.members.every((x) => votes.get(x.id) === true);
  }

  private combined(night: MockNight): Answers | null {
    const all = [...night.answers.values()];
    if (!all.length) return null;
    return {
      seen: STRICT_SEEN[Math.min(...all.map((a) => STRICT_SEEN.indexOf(a.seen)))],
      genres: [...new Set(all.flatMap((a) => a.genres))],
      noGenres: [...new Set(all.flatMap((a) => a.noGenres))],
      length: LENGTHS[Math.min(...all.map((a) => LENGTHS.indexOf(a.length)))],
      where: all.some((a) => a.where === 'now') ? 'now' : 'any',
    };
  }

  private view(night: MockNight, caller: Caller): Night {
    const me = this.memberOf(night, caller);
    const titles = Object.fromEntries(CARDS.map((c) => [c.id, c]));
    const matches = [...night.votes.keys()].filter((id) => this.isMatch(night, id));
    const swipes = Math.max(0, ...night.members.map((x) => x.swiped));
    const almost: Almost[] =
      swipes >= ALMOST_FROM
        ? [...night.votes.entries()]
            .map(([titleId, v]) => ({ titleId, yes: [...v.values()].filter(Boolean).length }))
            .filter((a) => a.yes === night.members.length - 1)
        : [];
    return {
      id: night.id,
      code: night.code,
      status: night.status,
      hostId: night.hostId,
      group: { id: 1, name: 'De Lijstr OG' },
      me: me?.id ?? null,
      members: night.members.map((x) => ({
        id: x.id,
        userId: x.userId,
        name: x.name,
        host: x.host,
        answered: x.answered,
        swiped: x.swiped,
        online: x.online,
      })),
      combined: this.combined(night),
      matches,
      almost,
      chosenTitleId: night.chosenTitleId,
      logged: !!me && night.logged.has(me.id),
      votes:
        night.status === 'done'
          ? [...night.votes.entries()].map(([titleId, v]) => ({
              titleId,
              yes: [...v.entries()].filter(([, yes]) => yes).map(([id]) => id),
            }))
          : null,
      titles,
    };
  }

  private together(caller: Caller, query: URLSearchParams): TogetherResponse | unknown {
    if (!caller.user) return fail(401, 'unauthenticated');
    const others = (query.get('users') ?? '')
      .split(',')
      .filter(Boolean)
      .map(Number)
      .filter((id) => id !== caller.user?.id);
    const people = [caller.user.id, ...others];
    const titles = CARDS.slice(0, 8).map((c, i) => {
      // a fixed pattern of who wants what; bit i = people[i]
      let mask = 0;
      people.forEach((_, k) => {
        if ((i + k) % 3 !== 2) mask |= 1 << k;
      });
      return { titleId: c.id, mask, n: people.filter((_, k) => mask & (1 << k)).length };
    });
    titles.sort((a, b) => b.n - a.n || a.titleId - b.titleId);
    const counts: Record<string, number> = {};
    for (const x of titles) counts[x.mask] = (counts[x.mask] ?? 0) + 1;
    return {
      users: people.map(
        (id) => this.userRefs.get(id) ?? { id, username: '', displayName: '?', initials: '?' },
      ),
      titles,
      counts,
      cards: Object.fromEntries(CARDS.slice(0, 8).map((c) => [c.id, c])),
    };
  }
}

function fail(status: number, code: string) {
  return (route: Route) =>
    route.fulfill({
      status,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status, errorCode: code, title: code }),
    });
}
