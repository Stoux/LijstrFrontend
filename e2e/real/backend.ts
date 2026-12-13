import { execFileSync } from 'node:child_process';
import { type APIRequest, type APIRequestContext, request } from '@playwright/test';
import type { AdminUser, Group, Invite } from '../../src/app/core/api/models';

/** Straight to the e2e backend (its own port and database), not through the dev server. */
export const API = 'http://127.0.0.1:8094/api/v1';
/** The suite's own database: never the dev one (`lijstr_v3`, real import). */
export const E2E_DB = process.env['LIJSTR_E2E_DB'] ?? 'lijstr_v3_e2e';

/**
 * SQL straight into the e2e database, for test data no API makes (old-site rows from the
 * importer). Refuses any other database. Returns the rows, one per line.
 */
export function e2eSql(sql: string): string[] {
  if (!E2E_DB.endsWith('_e2e')) throw new Error(`not an e2e database: ${E2E_DB}`);
  const out = execFileSync(
    'psql',
    ['-h', '127.0.0.1', '-U', 'postgres', '-d', E2E_DB, '-At', '-c', sql],
    {
      encoding: 'utf8',
    },
  );
  return out.split('\n').filter(Boolean);
}
const MAILPIT = 'http://127.0.0.1:8025/api/v1';
/** Every account the suite makes ends in this domain; cleanup only ever touches those. */
export const E2E_DOMAIN = '@e2e.lijstr.test';

/**
 * The local profile's seed admin (`LocalUserSeed`, local profile only). Override with
 * LIJSTR_E2E_ADMIN / LIJSTR_E2E_ADMIN_PASSWORD when the seed changes.
 */
export const ADMIN = {
  login: process.env['LIJSTR_E2E_ADMIN'] ?? 'dev-admin',
  password: process.env['LIJSTR_E2E_ADMIN_PASSWORD'] ?? 'lijstr-admin',
};

const unique = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

export type Person = ReturnType<typeof newPerson>;

/** Fictional, unique per run: the database outlives the tests. */
export function newPerson(prefix: string) {
  const id = `${prefix}-${unique()}`;
  return {
    username: id,
    displayName: `E2E ${prefix} ${id.slice(-4)}`,
    email: `${id}${E2E_DOMAIN}`,
    password: `geheim-${id}`,
  };
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** A logged-in API client (XSRF cookie pair handled): the seed admin or a test person. */
export class ApiSession {
  protected constructor(private readonly context: APIRequestContext) {}

  static async as(login: string, password: string): Promise<ApiSession> {
    const session = new ApiSession(await request.newContext({ baseURL: API }));
    await session.call('POST', '/auth/login', { login, password, rememberMe: false });
    return session;
  }

  async call(method: Method, path: string, data?: unknown): Promise<unknown> {
    if (method !== 'GET') {
      // any response carries the XSRF-TOKEN cookie (spa CSRF); writes echo it in the header
      await this.context.get(`${API}/ping`);
    }
    const state = await this.context.storageState();
    const xsrf = state.cookies.find((c) => c.name === 'XSRF-TOKEN')?.value ?? '';
    const response = await this.context.fetch(`${API}${path}`, {
      method,
      data,
      headers: { 'X-XSRF-TOKEN': xsrf },
    });
    if (!response.ok()) {
      throw new Error(`${method} ${path}: ${response.status()} ${await response.text()}`);
    }
    const text = await response.text();
    return text ? JSON.parse(text) : undefined;
  }

  dispose(): Promise<void> {
    return this.context.dispose();
  }
}

/** What one test made: its own group and people, so nothing touches the real group. */
export interface World {
  group: Group;
  people: (Person & { id: number })[];
}

/** The seed admin: makes test groups and people, and cleans them up again. */
export class AdminApi extends ApiSession {
  private readonly made: number[] = [];

  static async login(factory: APIRequest = request): Promise<AdminApi> {
    const api = new AdminApi(await factory.newContext({ baseURL: API }));
    await api.call('POST', '/auth/login', { ...ADMIN, rememberMe: false });
    return api;
  }

  async createUser(person: Person, permissions = ['movies', 'shows']): Promise<AdminUser> {
    const user = (await this.call('POST', '/admin/users', { ...person, permissions })) as AdminUser;
    this.made.push(user.id);
    return user;
  }

  async createGroup(): Promise<Group> {
    const slug = `e2e-${unique()}`;
    return (await this.call('POST', '/admin/groups', {
      name: `E2E ${slug.slice(-4)}`,
      slug,
      moviesEnabled: true,
      showsEnabled: true,
      public: false,
    })) as Group;
  }

  async addMember(groupId: number, userId: number): Promise<void> {
    await this.call('PUT', `/admin/groups/${groupId}/members/${userId}`);
  }

  /** A fresh group with `n` fictional members (films + series, nothing else). */
  async world(prefix: string, n: number): Promise<World> {
    const group = await this.createGroup();
    const people: World['people'] = [];
    for (let i = 0; i < n; i++) {
      const person = newPerson(`${prefix}${i + 1}`);
      const user = await this.createUser(person);
      await this.addMember(group.id, user.id);
      people.push({ ...person, id: user.id });
    }
    return { group, people };
  }

  async createInvite(email: string, groupId: number): Promise<Invite> {
    return (await this.call('POST', '/admin/invites', { email, groupId })) as Invite;
  }

  /**
   * Undo what this session made, as far as the API allows: people out of their groups and
   * deactivated (no hard deletes, on purpose); the groups stay, empty.
   */
  async cleanUp(extra: (u: AdminUser) => boolean = () => false): Promise<void> {
    await sweep(this, (u) => this.made.includes(u.id) || extra(u));
    this.made.length = 0;
  }
}

/** Takes matching test accounts (only `@e2e.lijstr.test`) out of every group, deactivates them. */
export async function sweep(admin: ApiSession, match: (u: AdminUser) => boolean): Promise<number> {
  const users = ((await admin.call('GET', '/admin/users')) as AdminUser[]).filter(
    (u) => u.email.endsWith(E2E_DOMAIN) && match(u),
  );
  const groups = (await admin.call('GET', '/admin/groups')) as Group[];
  for (const u of users) {
    for (const g of groups.filter((x) => x.members.some((m) => m.id === u.id))) {
      await admin.call('DELETE', `/admin/groups/${g.id}/members/${u.id}`);
    }
    if (!u.deactivated) await admin.call('PATCH', `/admin/users/${u.id}`, { deactivated: true });
  }
  return users.length;
}

/** Fails fast when Mailpit is down: mails sent meanwhile are lost, waiting won't bring them. */
export async function checkMailpit(): Promise<void> {
  const mailpit = await request.newContext();
  try {
    const info = await mailpit.get(`${MAILPIT}/info`).catch(() => null);
    if (!info?.ok()) {
      throw new Error(
        'Mailpit is not answering on http://127.0.0.1:8025 (brew services start mailpit)',
      );
    }
  } finally {
    await mailpit.dispose();
  }
}

interface MailpitSearch {
  messages: { ID: string; Subject: string }[];
}

/** The path of the first link to `pathPrefix` in the newest mail to `to`, waiting for it to land. */
export async function linkFromMail(to: string, pathPrefix: string): Promise<string> {
  const mailpit = await request.newContext();
  try {
    for (let attempt = 0; attempt < 40; attempt++) {
      const search = await mailpit.get(`${MAILPIT}/search`, { params: { query: `to:"${to}"` } });
      const { messages } = (await search.json()) as MailpitSearch;
      if (messages.length) {
        const message = await mailpit.get(`${MAILPIT}/message/${messages[0].ID}`);
        const { Text, HTML } = (await message.json()) as { Text: string; HTML: string };
        const match = new RegExp(`https?://[^\\s"'<>]+(${pathPrefix}[^\\s"'<>]+)`).exec(
          `${Text}\n${HTML}`,
        );
        if (match) {
          return match[1];
        }
        throw new Error(`no ${pathPrefix} link in the mail to ${to}`);
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    throw new Error(`no mail to ${to}`);
  } finally {
    await mailpit.dispose();
  }
}
