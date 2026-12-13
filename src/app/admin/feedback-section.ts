import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  resource,
  signal,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { adminFeedback } from '../core/api/fn/admin/admin-feedback';
import { adminFeedbackScreenshot } from '../core/api/fn/admin/admin-feedback-screenshot';
import { adminFeedbackStatus } from '../core/api/fn/admin/admin-feedback-status';
import type { FeedbackItem } from '../core/api/models';
import { Language } from '../core/i18n/i18n';
import { Preload, preloadedFor } from '../core/preload';
import { valueOr } from '../core/resource';
import { Avatar } from '../shared/ui/avatar';
import { RelativeTimePipe } from '../shared/ui/relative-time.pipe';

type Filter = 'new' | 'seen' | 'done' | 'all';
const FILTERS: Filter[] = ['new', 'seen', 'done', 'all'];

/** What users sent with the feedback button: text, page, screenshot; new → seen → done. */
@Component({
  selector: 'app-feedback-section',
  imports: [TranslocoDirective, HlmButtonImports, Avatar, RelativeTimePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      *transloco="let t; prefix: 'admin.feedback'"
      class="max-w-3xl"
      data-testid="admin-feedback"
    >
      <div class="mb-3 flex flex-wrap gap-1.5" role="group">
        @for (f of filters; track f) {
          <button
            type="button"
            class="chip py-1!"
            [class.chip-on]="filter() === f"
            [attr.aria-pressed]="filter() === f"
            (click)="filter.set(f)"
          >
            {{ t('filter.' + f) }}
          </button>
        }
      </div>
      @for (f of list(); track f.id) {
        <article class="card mb-3 p-4" data-testid="feedback-item">
          <div class="flex items-center gap-2 text-sm">
            @if (f.user; as u) {
              <app-avatar [initials]="u.initials" [seed]="u.id" [color]="u.color" [size]="22" />
              <b>{{ u.displayName }}</b>
            } @else {
              <span class="text-muted-foreground">{{ t('unknown') }}</span>
            }
            <span class="text-muted-foreground text-xs">· {{ f.at | relativeTime: lang() }}</span>
            <span class="chip ml-auto py-0.5! text-[11px]!">{{ t('filter.' + f.status) }}</span>
          </div>
          <p class="mt-2 text-sm whitespace-pre-line">{{ f.text }}</p>
          @if (f.pageUrl) {
            <a
              class="link mt-1 inline-block font-mono text-xs"
              [href]="f.pageUrl"
              target="_blank"
              rel="noopener"
            >
              {{ t('page') }}: {{ f.pageUrl }}
            </a>
          }
          @if (f.hasScreenshot) {
            <!-- same origin, so the session cookie comes along; the generated fn expects JSON -->
            <a [href]="shot(f)" target="_blank" rel="noopener">
              <img
                class="mt-3 max-h-80 rounded-ui border"
                [src]="shot(f)"
                [alt]="t('screenshot')"
                loading="lazy"
                data-testid="feedback-shot"
              />
            </a>
          }
          <div class="mt-3 flex flex-wrap gap-2">
            @if (f.status !== 'seen') {
              <button
                hlmBtn
                size="sm"
                variant="secondary"
                type="button"
                (click)="setStatus(f, 'seen')"
              >
                {{ t('markSeen') }}
              </button>
            }
            @if (f.status !== 'done') {
              <button hlmBtn size="sm" type="button" (click)="setStatus(f, 'done')">
                {{ t('markDone') }}
              </button>
            }
            @if (f.status !== 'new') {
              <button hlmBtn size="sm" variant="ghost" type="button" (click)="setStatus(f, 'new')">
                {{ t('reopen') }}
              </button>
            }
          </div>
        </article>
      } @empty {
        @if (!pending()) {
          <p class="text-muted-foreground text-sm">{{ t('none') }}</p>
        }
      }
    </section>
  `,
})
export class FeedbackSection {
  private readonly api = inject(Api);
  protected readonly lang = inject(Language).current;
  protected readonly filters = FILTERS;

  protected readonly filter = signal<Filter>('new');
  private readonly preload = inject(Preload);
  private readonly query = computed(() => {
    const f = this.filter();
    return f === 'all' ? {} : { status: f };
  });
  protected readonly items = resource({
    params: () => this.query(),
    loader: ({ params }) => this.preload.take(adminFeedback, params),
  });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => [adminFeedback, this.query()] as const);
  protected readonly list = computed(() => valueOr(this.items, null) ?? this.first() ?? []);
  protected readonly pending = computed(() => this.items.isLoading() && !this.first());

  protected shot(item: FeedbackItem): string {
    return adminFeedbackScreenshot.PATH.replace('{id}', String(item.id));
  }

  protected async setStatus(item: FeedbackItem, status: Exclude<Filter, 'all'>): Promise<void> {
    await this.api.invoke(adminFeedbackStatus, { id: item.id, body: { status } });
    this.items.update((list) => {
      const updated = (list ?? []).map((f) => (f.id === item.id ? { ...f, status } : f));
      const f = this.filter();
      return f === 'all' ? updated : updated.filter((x) => x.status === f);
    });
  }
}
