import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  resource,
  signal,
  viewChildren,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideDownload, lucideRefreshCw, lucideServer } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { createConnection } from '../core/api/fn/integrations/create-connection';
import { getConnection } from '../core/api/fn/integrations/get-connection';
import { getConnectionAccess } from '../core/api/fn/integrations/get-connection-access';
import { listConnectionCandidates } from '../core/api/fn/integrations/list-connection-candidates';
import { setConnectionAccess } from '../core/api/fn/integrations/set-connection-access';
import { testConnection } from '../core/api/fn/integrations/test-connection';
import { updateConnection } from '../core/api/fn/integrations/update-connection';
import type { ConnectionKind, ServerInfo, UserRef } from '../core/api/models';
import { apiContext } from '../core/http/api-context';
import { problemOf } from '../core/http/problem';
import { AccessPicker } from './ui/access-picker';
import { AccountMapping } from './ui/account-mapping';
import { SeerrDefaultsPicker } from './ui/seerr-defaults';
import { WebhookBlock } from './ui/webhook-block';

type Step = 'type' | 'connection' | 'users' | 'requests' | 'access' | 'webhook';
const MEDIA_STEPS: Step[] = ['type', 'connection', 'users', 'access', 'webhook'];
const SEERR_STEPS: Step[] = ['type', 'connection', 'requests', 'access'];
export const KINDS: ConnectionKind[] = ['jellyfin', 'plex', 'seerr'];
const POLL_MS = 2500;

/**
 * A new connection as steps (OPEN-QUESTIONS §27): Type → Verbinding (the test must pass) →
 * Gebruikers → Toegang → Webhook (waits for the first event); Seerr: Type → Verbinding →
 * Aanvragen → Toegang. The connection is created when you leave Verbinding.
 */
@Component({
  selector: 'app-new-connection',
  imports: [
    RouterLink,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    AccessPicker,
    AccountMapping,
    SeerrDefaultsPicker,
    WebhookBlock,
  ],
  providers: [provideIcons({ lucideDownload, lucideRefreshCw, lucideServer })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './new-connection.html',
})
export class NewConnection {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly kinds = KINDS;

  protected readonly kind = signal<ConnectionKind>('jellyfin');
  protected readonly steps = computed(() => (this.kind() === 'seerr' ? SEERR_STEPS : MEDIA_STEPS));
  protected readonly at = signal(0);
  protected readonly step = computed(() => this.steps()[this.at()]);

  protected readonly name = signal('');
  protected readonly baseUrl = signal('');
  protected readonly apiKey = signal('');
  protected readonly test = signal<'idle' | 'testing' | 'ok' | 'failed'>('idle');
  protected readonly info = signal<ServerInfo | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly id = signal<number | null>(null);
  protected readonly webhookUrl = signal<string | null>(null);
  protected readonly access = signal<number[]>([]);
  protected readonly firstEvent = signal<string | null>(null);
  private readonly seerr = viewChildren(SeerrDefaultsPicker);

  private readonly candidatesRes = resource({
    loader: () => this.api.invoke(listConnectionCandidates, {}),
  });
  protected readonly candidates = computed<UserRef[]>(() =>
    this.candidatesRes.hasValue() ? (this.candidatesRes.value() ?? []) : [],
  );

  private poll: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopPolling());
  }

  protected pickKind(kind: ConnectionKind, label: string): void {
    this.kind.set(kind);
    if (!this.name()) this.name.set(label);
    this.at.set(1);
  }

  /** Any change to the connection fields asks for a new test. */
  protected edit(field: 'name' | 'baseUrl' | 'apiKey', value: string): void {
    this[field].set(value);
    if (field !== 'name') this.test.set('idle');
  }

  protected async runTest(): Promise<void> {
    this.test.set('testing');
    this.error.set(null);
    try {
      this.info.set(
        await this.api.invoke(
          testConnection,
          { body: { kind: this.kind(), baseUrl: this.baseUrl().trim(), apiKey: this.apiKey() } },
          apiContext({ inline: ['connection_failed', 'validation_failed'] }),
        ),
      );
      this.test.set('ok');
    } catch (e) {
      this.error.set(problemOf(e)?.detail ?? null);
      this.test.set('failed');
    }
  }

  protected canNext(): boolean {
    return this.step() !== 'connection' || (this.test() === 'ok' && !!this.name().trim());
  }

  protected back(): void {
    if (this.at() === 0) {
      void this.router.navigate(['/instellingen/integraties']);
    } else {
      this.at.update((n) => n - 1);
    }
  }

  protected async next(): Promise<void> {
    this.busy.set(true);
    try {
      await this.leave(this.step());
    } finally {
      this.busy.set(false);
    }
    if (this.at() < this.steps().length - 1) {
      this.at.update((n) => n + 1);
      if (this.step() === 'webhook') this.startPolling();
    } else {
      void this.router.navigate(['/instellingen/integraties']);
    }
  }

  /** What leaving a step saves. */
  private async leave(step: Step): Promise<void> {
    const id = this.id();
    if (step === 'connection') {
      const body = { name: this.name().trim(), baseUrl: this.baseUrl().trim() };
      if (id === null) {
        const created = await this.api.invoke(createConnection, {
          body: { ...body, kind: this.kind(), apiKey: this.apiKey() },
        });
        this.id.set(created.connection.id);
        this.webhookUrl.set(created.webhookUrl ?? null);
        const access = await this.api.invoke(getConnectionAccess, { id: created.connection.id });
        this.access.set(access.map((u) => u.id));
      } else {
        await this.api.invoke(updateConnection, {
          id,
          body: { ...body, apiKey: this.apiKey() },
        });
      }
    } else if (step === 'requests' && id !== null) {
      const [movies, shows] = this.seerr();
      await this.api.invoke(updateConnection, {
        id,
        body: {
          settings: {
            movieDefaults: movies?.resolved() ?? null,
            showDefaults: shows?.resolved() ?? null,
          },
        },
      });
    } else if (step === 'access' && id !== null) {
      await this.api.invoke(setConnectionAccess, { id, body: { userIds: this.access() } });
    }
  }

  private startPolling(): void {
    this.stopPolling();
    this.poll = setInterval(() => void this.check(), POLL_MS);
    void this.check();
  }

  private async check(): Promise<void> {
    const id = this.id();
    if (id === null) return;
    const c = await this.api.invoke(getConnection, { id }, apiContext({ quiet: true }));
    if (c.lastEventAt) {
      this.firstEvent.set(c.lastEventAt);
      this.stopPolling();
    }
  }

  private stopPolling(): void {
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
  }
}
