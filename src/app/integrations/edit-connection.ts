import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  numberAttribute,
  resource,
  signal,
  viewChildren,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideRefreshCw, lucideTrash2 } from '@ng-icons/lucide';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { deleteConnection } from '../core/api/fn/integrations/delete-connection';
import { getConnection } from '../core/api/fn/integrations/get-connection';
import { getConnectionAccess } from '../core/api/fn/integrations/get-connection-access';
import { listConnectionCandidates } from '../core/api/fn/integrations/list-connection-candidates';
import { retestConnection } from '../core/api/fn/integrations/retest-connection';
import { setConnectionAccess } from '../core/api/fn/integrations/set-connection-access';
import { syncConnectionLibrary } from '../core/api/fn/integrations/sync-connection-library';
import { updateConnection } from '../core/api/fn/integrations/update-connection';
import type { ConnectionView, ServerInfo, SyncResult, UserRef } from '../core/api/models';
import { apiContext } from '../core/http/api-context';
import { problemOf } from '../core/http/problem';
import { Language } from '../core/i18n/i18n';
import { Notifier } from '../core/notify/notifier';
import { RelativeTimePipe } from '../shared/ui/relative-time.pipe';
import { AccessPicker } from './ui/access-picker';
import { AccountMapping } from './ui/account-mapping';
import { SeerrDefaultsPicker } from './ui/seerr-defaults';
import { WebhookBlock } from './ui/webhook-block';

/**
 * Editing a connection is one page with sections (OPEN-QUESTIONS §27): connection and test,
 * playback (auto-log, off by default), webhook, library sync, Seerr defaults, access and account
 * mapping. Account mapping and sync save on their own; the rest with Opslaan.
 */
@Component({
  selector: 'app-edit-connection',
  imports: [
    RouterLink,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    RelativeTimePipe,
    AccessPicker,
    AccountMapping,
    SeerrDefaultsPicker,
    WebhookBlock,
  ],
  providers: [provideIcons({ lucideRefreshCw, lucideTrash2 })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './edit-connection.html',
})
export class EditConnection {
  readonly id = input.required({ transform: numberAttribute });

  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  protected readonly language = inject(Language);

  private readonly loaded = resource({
    params: () => this.id(),
    loader: ({ params }) => this.api.invoke(getConnection, { id: params }),
  });
  protected readonly connection = linkedSignal<ConnectionView | null>(() =>
    this.loaded.hasValue() ? (this.loaded.value() ?? null) : null,
  );
  private readonly accessRes = resource({
    params: () => this.id(),
    loader: ({ params }) => this.api.invoke(getConnectionAccess, { id: params }),
  });
  private readonly candidatesRes = resource({
    loader: () => this.api.invoke(listConnectionCandidates, {}),
  });
  protected readonly candidates = computed<UserRef[]>(() =>
    this.candidatesRes.hasValue() ? (this.candidatesRes.value() ?? []) : [],
  );

  // the form starts from the first load; a refresh after sync mustn't undo your edits
  private readonly initial = computed(() =>
    this.loaded.hasValue() ? (this.loaded.value() ?? null) : null,
  );
  protected readonly name = linkedSignal(() => this.initial()?.name ?? '');
  protected readonly baseUrl = linkedSignal(() => this.initial()?.baseUrl ?? '');
  /** Empty = keep the stored key (it never comes back from the server). */
  protected readonly apiKey = signal('');
  protected readonly autoLog = linkedSignal(() => this.initial()?.autoLog ?? false);
  protected readonly access = linkedSignal<number[]>(() =>
    this.accessRes.hasValue() ? (this.accessRes.value() ?? []).map((u) => u.id) : [],
  );
  protected readonly webhookUrl = signal<string | null>(null);

  protected readonly test = signal<'idle' | 'testing' | 'ok' | 'failed'>('idle');
  protected readonly info = signal<ServerInfo | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly syncing = signal(false);
  protected readonly synced = signal<SyncResult | null>(null);
  protected readonly saving = signal(false);
  protected readonly confirmDelete = signal(false);
  private readonly seerr = viewChildren(SeerrDefaultsPicker);

  protected async retest(): Promise<void> {
    this.test.set('testing');
    this.error.set(null);
    try {
      this.info.set(
        await this.api.invoke(
          retestConnection,
          { id: this.id() },
          apiContext({ inline: ['connection_failed'] }),
        ),
      );
      this.test.set('ok');
    } catch (e) {
      this.error.set(problemOf(e)?.detail ?? null);
      this.test.set('failed');
    }
  }

  protected async sync(): Promise<void> {
    this.syncing.set(true);
    try {
      this.synced.set(await this.api.invoke(syncConnectionLibrary, { id: this.id() }));
      this.connection.set(await this.api.invoke(getConnection, { id: this.id() }));
    } finally {
      this.syncing.set(false);
    }
  }

  protected async save(): Promise<void> {
    const c = this.connection();
    if (!c) return;
    this.saving.set(true);
    try {
      const [movies, shows] = this.seerr();
      await this.api.invoke(updateConnection, {
        id: c.id,
        body: {
          name: this.name().trim(),
          baseUrl: this.baseUrl().trim(),
          apiKey: this.apiKey() || null,
          autoLog: this.autoLog(),
          settings:
            c.kind === 'seerr'
              ? {
                  ...c.settings,
                  movieDefaults: movies?.resolved() ?? c.settings.movieDefaults ?? null,
                  showDefaults: shows?.resolved() ?? c.settings.showDefaults ?? null,
                }
              : null,
        },
      });
      await this.api.invoke(setConnectionAccess, { id: c.id, body: { userIds: this.access() } });
      this.notifier.success(this.transloco.translate('integrations.edit.saved'));
      void this.router.navigate(['/instellingen/integraties']);
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    await this.api.invoke(deleteConnection, { id: this.id() });
    void this.router.navigate(['/instellingen/integraties']);
  }
}
