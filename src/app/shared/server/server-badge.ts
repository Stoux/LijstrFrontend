import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideServer } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { RequestDialog, type RequestSeason } from './request-dialog';
import { RequestTargets } from './request-targets';

/**
 * Where a title stands on the servers you may use. Hand-typed until the backend puts
 * `serverAvailability` in the overlay / title detail (lead, M7).
 */
export interface ServerAvailability {
  state: 'available' | 'partial' | 'requested' | 'downloading' | 'missing';
  /** "Joris' Jellyfin" */
  server?: string | null;
  /** "1080p · toegevoegd 3 mnd geleden", "62 %" */
  detail?: string | null;
}

/**
 * The "Op Joris' Jellyfin" badge on title pages with its states (prototype integrations.html):
 * on a server, partly, requested, downloading, not on a server (with Aanvragen when you can
 * request through Seerr). Without availability and without request access: nothing.
 */
@Component({
  selector: 'app-server-badge',
  imports: [NgIcon, TranslocoDirective, HlmButtonImports, RequestDialog],
  providers: [provideIcons({ lucideServer })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block empty:hidden' },
  template: `
    @if (state(); as s) {
      <div
        *transloco="let t; prefix: 'server.badge'"
        class="card flex items-center gap-3 p-3"
        data-testid="server-badge"
        [attr.data-state]="s"
      >
        <span
          class="grid size-9 shrink-0 place-items-center rounded-ui"
          [class.bg-primary]="s === 'available'"
          [class.text-primary-foreground]="s === 'available'"
          [class.bg-secondary]="s !== 'available'"
          [class.text-muted-foreground]="s !== 'available' && s !== 'partial'"
          [style.background]="s === 'partial' ? '#f2a93b' : null"
          [style.color]="s === 'partial' ? '#000' : null"
        >
          <ng-icon name="lucideServer" size="16" />
        </span>
        <div class="min-w-0 flex-1 text-sm">
          <b class="block truncate">{{
            s === 'available' ? t('available', { server: server() }) : t('state.' + s)
          }}</b>
          @if (detail(); as d) {
            <span class="text-muted-foreground block truncate text-xs">{{ d }}</span>
          } @else if (s === 'missing' && targets().length) {
            <span class="text-muted-foreground block truncate text-xs">{{
              t('canFetch', { name: targets()[0].name })
            }}</span>
          }
        </div>
        @if (canRequest()) {
          <button
            hlmBtn
            size="sm"
            type="button"
            (click)="dialog.set(true)"
            data-testid="request-open"
          >
            {{ t('request') }}
          </button>
        }
      </div>
    }
    @if (dialog()) {
      <app-request-dialog
        [titleId]="titleId()"
        [title]="title()"
        [poster]="poster()"
        [seasons]="seasons()"
        (requested)="requestedHere($event)"
        (closed)="dialog.set(false)"
      />
    }
  `,
})
export class ServerBadge {
  readonly titleId = input.required<number>();
  readonly title = input.required<string>();
  readonly poster = input<string | null>(null);
  readonly availability = input<ServerAvailability | null>(null);
  /** Series: main seasons with what's on the server. */
  readonly seasons = input<readonly RequestSeason[]>([]);

  protected readonly targets = inject(RequestTargets).list;
  protected readonly dialog = signal(false);
  /** Requested from this page, before the next load says so. */
  private readonly local = linkedSignal<ServerAvailability | null>(() => this.availability());

  protected readonly state = computed(() => {
    const a = this.local();
    if (a) return a.state;
    return this.targets().length ? 'missing' : null;
  });
  protected readonly server = computed(() => this.local()?.server ?? '');
  protected readonly detail = computed(() => this.local()?.detail ?? null);
  protected readonly canRequest = computed(
    () =>
      this.targets().some((c) => c.linked) &&
      (this.state() === 'missing' || this.state() === 'partial'),
  );

  protected requestedHere(name: string): void {
    this.local.set({ state: 'requested', server: name, detail: null });
  }
}
