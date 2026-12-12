import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideExternalLink, lucideServer } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { CurrentGroup } from '../../core/auth/current-group';
import { FilmStore } from '../../films/data/film-store';
import { ShowStore } from '../../series/data/show-store';
import { RequestDialog, type RequestSeason } from './request-dialog';
import { RequestTargets } from './request-targets';

type BadgeState = 'available' | 'requested' | 'missing';

/**
 * The "Op Joris' Jellyfin" badge on title pages (prototype integrations.html): on a server you
 * may use (from the list overlay's `servers`), requested from here, or not on a server with
 * Aanvragen when you can request through Seerr. Nothing until the overlay is in, and nothing
 * for someone without any server access.
 */
@Component({
  selector: 'app-server-badge',
  imports: [NgIcon, TranslocoDirective, HlmButtonImports, RequestDialog],
  providers: [provideIcons({ lucideExternalLink, lucideServer })],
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
          [class.text-muted-foreground]="s !== 'available'"
        >
          <ng-icon name="lucideServer" size="16" />
        </span>
        <div class="min-w-0 flex-1 text-sm">
          <b class="block truncate">{{
            s === 'available'
              ? t('available', { server: copies()[0].connectionName })
              : t('state.' + s)
          }}</b>
          @if (s === 'available' && copies().length > 1) {
            <span class="text-muted-foreground block truncate text-xs">{{
              t('more', { n: copies().length - 1 })
            }}</span>
          } @else if (s === 'requested') {
            <span class="text-muted-foreground block truncate text-xs">{{
              t('via', { name: requestedVia() })
            }}</span>
          } @else if (s === 'missing' && targets().length) {
            <span class="text-muted-foreground block truncate text-xs">{{
              t('canFetch', { name: targets()[0].name })
            }}</span>
          }
        </div>
        @if (s === 'available' && copies()[0].link; as link) {
          <a
            hlmBtn
            variant="secondary"
            size="sm"
            [href]="link"
            target="_blank"
            rel="noopener"
            data-testid="server-open"
          >
            {{ t('open') }} <ng-icon name="lucideExternalLink" size="12" />
          </a>
        } @else if (canRequest()) {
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
        (requested)="requestedVia.set($event)"
        (closed)="dialog.set(false)"
      />
    }
  `,
})
export class ServerBadge {
  readonly kind = input.required<'movie' | 'show'>();
  readonly titleId = input.required<number>();
  readonly title = input.required<string>();
  readonly poster = input<string | null>(null);
  /** Series: main seasons with what's on the server. */
  readonly seasons = input<readonly RequestSeason[]>([]);

  private readonly films = inject(FilmStore);
  private readonly shows = inject(ShowStore);
  protected readonly targets = inject(RequestTargets).list;
  protected readonly dialog = signal(false);
  /** The Seerr it was requested through from this page, before the next sync says so. */
  protected readonly requestedVia = signal<string | null>(null);

  private readonly store = computed(() => (this.kind() === 'show' ? this.shows : this.films));
  /** Null until the overlay is in: don't claim "not on a server" before we know. */
  private readonly servers = computed(() => this.store().overlay()?.servers ?? null);
  protected readonly copies = computed(() => this.servers()?.[this.titleId()] ?? []);

  protected readonly state = computed((): BadgeState | null => {
    if (!this.servers()) return null;
    if (this.copies().length) return 'available';
    if (this.requestedVia()) return 'requested';
    return this.targets().length ? 'missing' : null;
  });
  protected readonly canRequest = computed(
    () => this.state() === 'missing' && this.targets().some((c) => c.linked),
  );

  constructor() {
    // a title page opened directly: load the list overlay the badge reads from
    const group = inject(CurrentGroup);
    effect(() => {
      const slug = group.slug();
      if (slug) this.store().prefetch(slug);
    });
  }
}
