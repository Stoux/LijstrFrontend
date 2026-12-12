import { type APIRequestContext, request } from '@playwright/test';
import type { Group, Invite } from '../../src/app/core/api/models';

/** Straight to the backend, not through the dev server. */
const API = 'http://127.0.0.1:8090/api/v1';
const MAILPIT = 'http://127.0.0.1:8025/api/v1';

/**
 * The local profile's seed admin (`LocalUserSeed`, local profile only). Override with
 * LIJSTR_E2E_ADMIN / LIJSTR_E2E_ADMIN_PASSWORD when the seed changes.
 */
export const ADMIN = {
  login: process.env['LIJSTR_E2E_ADMIN'] ?? 'dev-admin',
  password: process.env['LIJSTR_E2E_ADMIN_PASSWORD'] ?? 'lijstr-admin',
};

/** Fictional, unique per run: the database outlives the tests. */
export function newPerson(prefix: string) {
  const id = `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  return {
    username: id,
    displayName: `E2E ${prefix} ${id.slice(-4)}`,
    email: `${id}@e2e.lijstr.test`,
    password: `geheim-${id}`,
  };
}

/** An API client logged in as the seed admin, with the XSRF cookie pair handled. */
export class AdminApi {
  private constructor(private readonly context: APIRequestContext) {}

  static async login(): Promise<AdminApi> {
    const api = new AdminApi(await request.newContext({ baseURL: API }));
    await api.call('POST', '/auth/login', { ...ADMIN, rememberMe: false });
    return api;
  }

  async createUser(person: ReturnType<typeof newPerson>): Promise<void> {
    await this.call('POST', '/admin/users', { ...person, permissions: ['movies'] });
  }

  async createInvite(email: string): Promise<Invite> {
    const groups = (await this.call('GET', '/admin/groups')) as Group[];
    const group = groups.find((g) => g.slug === 'de-lijstr-og') ?? groups[0];
    return (await this.call('POST', '/admin/invites', {
      email,
      groupId: group?.id ?? null,
    })) as Invite;
  }

  dispose(): Promise<void> {
    return this.context.dispose();
  }

  private async call(method: 'GET' | 'POST', path: string, data?: unknown): Promise<unknown> {
    if (method !== 'GET') {
      // any response carries the XSRF-TOKEN cookie (spa CSRF); POSTs echo it in the header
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
