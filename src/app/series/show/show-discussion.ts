import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideEyeOff, lucidePlus } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { memberColor } from '../../films/list/cells';
import { Language } from '../../core/i18n/i18n';
import { valueOr } from '../../core/resource';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';
import { SeriesApi } from '../data/series-api';
import type { ShowComment } from '../data/series-models';

/** Discussie: talk about the show itself (replies to someone's score live on Meningen). */
@Component({
  selector: 'app-show-discussion',
  imports: [NgIcon, TranslocoDirective, HlmButtonImports, ShortDatePipe],
  providers: [provideIcons({ lucideEyeOff, lucidePlus })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section *transloco="let t; prefix: 'series.show.discussion'" data-testid="discussion">
      <div class="mb-3 flex items-center gap-3">
        <h2 class="h-display text-2xl">
          {{ t('title') }}
          <span class="text-muted-foreground num text-base">{{ list().length }}</span>
        </h2>
        @if (!composing()) {
          <button
            hlmBtn
            variant="secondary"
            size="sm"
            type="button"
            class="ml-auto"
            (click)="composing.set(true)"
          >
            <ng-icon name="lucidePlus" size="12" /> {{ t('add') }}
          </button>
        }
      </div>
      @if (composing()) {
        <form
          class="card mb-4 p-3"
          (submit)="$event.preventDefault(); post(body.value); body.value = ''"
        >
          <textarea
            #body
            rows="2"
            class="input resize-none border-0! bg-transparent!"
            [placeholder]="t('placeholder')"
            [attr.aria-label]="t('add')"
          ></textarea>
          <div class="mt-2 flex items-center gap-2 text-xs">
            <button
              type="button"
              class="chip"
              [class.chip-on]="spoiler()"
              (click)="spoiler.set(!spoiler())"
            >
              <ng-icon name="lucideEyeOff" size="12" /> {{ t('spoiler') }}
            </button>
            <button
              hlmBtn
              variant="ghost"
              size="sm"
              type="button"
              class="ml-auto"
              (click)="composing.set(false)"
            >
              {{ t('cancel') }}
            </button>
            <button hlmBtn size="sm" type="submit">{{ t('post') }}</button>
          </div>
        </form>
      }
      @if (!list().length) {
        <p class="text-muted-foreground text-sm">{{ t('empty') }}</p>
      }
      <div class="space-y-5">
        @for (c of list(); track c.id) {
          <div class="flex gap-3">
            <span
              class="fl-avatar size-[30px]! text-[11px]!"
              [style.background]="color(c.author.id)"
              >{{ c.author.initials }}</span
            >
            <div class="min-w-0 flex-1">
              <div class="text-sm">
                <b>{{ c.author.displayName.split(' ')[0] }}</b>
                <span class="text-muted-foreground text-xs">
                  {{ c.createdAt | shortDate: language.current() }}</span
                >
                @if (c.spoiler) {
                  <span class="chip ml-1 text-[10px]!">{{ t('spoilerChip') }}</span>
                }
              </div>
              @if (c.spoiler && !shown().has(c.id)) {
                <button
                  type="button"
                  class="mt-0.5 text-left text-sm blur-[5px] select-none"
                  [attr.aria-label]="t('reveal')"
                  (click)="reveal(c.id)"
                >
                  {{ c.bodyMd }}
                </button>
              } @else {
                <div class="mt-0.5 text-sm whitespace-pre-line">{{ c.bodyMd }}</div>
              }
            </div>
          </div>
        }
      </div>
    </section>
  `,
})
export class ShowDiscussion {
  readonly showId = input.required<number>();
  readonly group = input.required<string>();

  private readonly api = inject(SeriesApi);
  protected readonly language = inject(Language);
  protected readonly composing = signal(false);
  protected readonly spoiler = signal(false);
  protected readonly shown = signal(new Set<number>());
  private readonly added = signal<ShowComment[]>([]);

  private readonly comments = resource({
    params: () => ({ id: this.showId(), group: this.group() }),
    loader: ({ params }) => this.api.comments(params.id, params.group),
  });

  protected readonly list = computed(() => [
    ...valueOr(this.comments, [] as ShowComment[]).filter((c) => !c.deleted && c.parentId == null),
    ...this.added(),
  ]);

  protected color(id: number): string {
    return memberColor(id);
  }

  protected reveal(id: number): void {
    this.shown.update((s) => new Set([...s, id]));
  }

  protected async post(body: string): Promise<void> {
    const text = body.trim();
    if (!text) {
      return;
    }
    const comment = await this.api.postComment(this.showId(), {
      bodyMd: text,
      spoiler: this.spoiler(),
    });
    this.added.update((list) => [...list, comment]);
    this.composing.set(false);
    this.spoiler.set(false);
  }
}
