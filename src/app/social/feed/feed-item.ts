import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronDown, lucideEllipsis } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { CurrentGroup } from '../../core/auth/current-group';
import { Language } from '../../core/i18n/i18n';
import { MdText } from '../../shared/thread/md-text';
import { Reactions } from '../../shared/thread/reactions';
import { Thread } from '../../shared/thread/thread';
import { Avatar } from '../../shared/ui/avatar';
import { RelativeTimePipe } from '../../shared/ui/relative-time.pipe';
import { ScoreBadge } from '../../shared/ui/score-badge';
import { TMDB } from '../../shared/ui/tmdb';
import type { EpRef, FeedItem, SocialCard } from '../data/social-models';

export function titleLink(t: SocialCard): unknown[] {
  return [t.kind === 'show' ? '/series' : '/film', t.id];
}

export const epCodeOf = (e: EpRef | null | undefined): string => (e ? `S${e.s}E${e.e}` : '');

/**
 * One feed line (prototype feed.html): who did what to which title, the text (reviews,
 * comments; gated past your progress), and acting on it: reactions, an inline thread
 * ("Reageer") and ⋯ for the title. A bundle starts folded into one line with avatars.
 */
@Component({
  selector: 'app-feed-item',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    NgIcon,
    TranslocoDirective,
    Avatar,
    RelativeTimePipe,
    ScoreBadge,
    MdText,
    Reactions,
    Thread,
  ],
  providers: [provideIcons({ lucideChevronDown, lucideEllipsis })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block py-3', '[attr.data-kind]': 'item().kind' },
  template: `
    <ng-container *transloco="let t; prefix: 'social.feed'">
      @let f = item();
      @if (f.bundle && f.bundle.count > 1 && !unfolded()) {
        <button
          type="button"
          class="flex w-full gap-3 text-left"
          data-testid="feed-bundle"
          (click)="unfold()"
        >
          <span class="flex w-10 shrink-0 -space-x-2 pt-0.5">
            @for (a of f.bundle.actors.slice(0, 3); track a.id) {
              <app-avatar
                [initials]="a.initials"
                [seed]="a.id"
                [size]="24"
                [name]="a.displayName"
              />
            }
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-sm">
              @if (f.kind === 'episodes') {
                <b>{{ first(f.actor.displayName) }}</b>
                <span class="text-muted-foreground">
                  {{ t('bundle.episodes', { n: f.bundle.count }) }}&nbsp;</span
                >
                <b>{{ f.title?.title }}</b>
                @if (f.bundle.from && f.bundle.to) {
                  <span class="text-muted-foreground">
                    ({{ code(f.bundle.from) }} – {{ code(f.bundle.to) }})</span
                  >
                }
              } @else {
                <b>{{ t('bundle.people', { n: f.bundle.count }) }}</b>
                <span class="text-muted-foreground">
                  {{
                    f.season ? t('bundle.season', { n: f.season }) : t('bundle.rated')
                  }}&nbsp;</span
                >
                <b>{{ f.title?.title }}</b>
              }
            </span>
            <span class="text-muted-foreground mt-1 block text-[11px]">
              {{ f.at | relativeTime: lang() }} · {{ t('bundle.tap', { n: f.bundle.count }) }}
            </span>
          </span>
          @if (f.title) {
            <ng-container *ngTemplateOutlet="poster; context: { $implicit: f.title }" />
          }
        </button>
      } @else if (f.bundle && f.bundle.children.length && unfolded()) {
        <button
          type="button"
          class="text-muted-foreground mb-2 inline-flex items-center gap-1 text-xs"
          (click)="unfolded.set(false)"
        >
          <ng-icon name="lucideChevronDown" size="12" class="rotate-180" /> {{ t('fold') }}
        </button>
        <div class="divide-y">
          @for (child of f.bundle.children; track child.id) {
            <app-feed-item [item]="child" (act)="act.emit($event)" />
          }
        </div>
      } @else {
        <div class="flex gap-3">
          <app-avatar
            class="shrink-0"
            [initials]="f.actor.initials"
            [seed]="f.actor.id"
            [size]="32"
            [name]="f.actor.displayName"
          />
          <div class="min-w-0 flex-1">
            <div class="text-sm">
              <b>{{ first(f.actor.displayName) }}</b>
              <span class="text-muted-foreground">
                {{
                  t('verb.' + f.kind, { n: f.season ?? '', list: f.list?.name ?? '' })
                }}&nbsp;</span
              >
              @if (f.title; as title) {
                <a class="font-semibold" [routerLink]="link()">{{ title.title }}</a>
                @if (f.episode) {
                  <span class="text-muted-foreground"> · {{ code(f.episode) }}</span>
                }
              }
            </div>
            @if (text(); as body) {
              @if (f.gated && !readAnyway()) {
                <button
                  type="button"
                  class="text-muted-foreground mt-1.5 w-full rounded-ui border border-dashed p-2.5 text-left text-xs"
                  data-testid="feed-gated"
                  (click)="readAnyway.set(true)"
                >
                  {{ t('gated', { code: code(f.episode) }) }}
                </button>
              } @else {
                <app-md-text
                  class="mt-1.5 border-l-2 border-primary pl-2 text-sm"
                  [class.line-clamp-3]="!expanded()"
                  [text]="body"
                  (click)="expanded.set(true)"
                />
              }
            }
            @if (f.reason) {
              <p class="text-muted-foreground mt-1 text-xs italic">“{{ f.reason }}”</p>
            }
            <div
              class="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]"
            >
              <span>{{ f.at | relativeTime: lang() }}</span>
              @if (reactTarget(); as target) {
                @if (!f.gated || readAnyway()) {
                  <app-reactions
                    [target]="target.kind"
                    [targetId]="target.id"
                    [reactions]="f.reactions"
                  />
                  <button
                    type="button"
                    class="hover:text-foreground ml-1"
                    data-testid="feed-reply"
                    (click)="replying.set(!replying())"
                  >
                    {{
                      f.replies === 1
                        ? t('oneReply')
                        : f.replies
                          ? t('replies', { n: f.replies })
                          : t('reply')
                    }}
                  </button>
                }
              }
              @if (f.title) {
                <button
                  type="button"
                  class="hover:bg-secondary ml-auto grid size-6 place-items-center rounded-full"
                  [attr.aria-label]="t('actions', { title: f.title.title })"
                  (click)="act.emit(f)"
                >
                  <ng-icon name="lucideEllipsis" size="14" />
                </button>
              }
            </div>
            @if (replying() && f.title && group.slug(); as slug) {
              <app-thread
                class="mt-2 border-l-2 pl-3"
                [titleId]="f.title.id"
                [group]="slug"
                [onUser]="threadOnUser()"
                [season]="f.kind === 'season_rating' ? (f.season ?? null) : null"
                [episodeId]="f.kind === 'episode_comment' ? (f.episode?.id ?? null) : null"
                [placeholder]="t('replyTo', { name: first(f.actor.displayName) })"
              />
            }
          </div>
          @if (f.title) {
            <ng-container *ngTemplateOutlet="poster; context: { $implicit: f.title }" />
          }
          @if (f.rating?.s; as s) {
            <app-score-badge class="shrink-0" [score]="s" />
          }
        </div>
      }

      <ng-template #poster let-title>
        <a class="shrink-0" [routerLink]="titleLink(title)" tabindex="-1" aria-hidden="true">
          @if (title.poster) {
            <img
              class="aspect-[2/3] w-10 rounded-ui object-cover"
              [src]="tmdb + 'w92' + title.poster"
              alt=""
              loading="lazy"
            />
          } @else {
            <span class="bg-secondary block aspect-[2/3] w-10 rounded-ui"></span>
          }
        </a>
      </ng-template>
    </ng-container>
  `,
})
export class FeedItemView {
  readonly item = input.required<FeedItem>();
  /** ⋯ on a title. */
  readonly act = output<FeedItem>();

  protected readonly group = inject(CurrentGroup);
  protected readonly lang = inject(Language).current;
  protected readonly tmdb = TMDB;
  protected readonly titleLink = titleLink;
  protected readonly unfolded = signal(false);
  protected readonly expanded = signal(false);
  protected readonly readAnyway = signal(false);
  protected readonly replying = signal(false);

  protected readonly link = computed(() => {
    const f = this.item();
    if (!f.title) return [];
    if (f.title.kind === 'show' && f.episode && f.kind === 'episode_comment') {
      return ['/series', f.title.id, 'aflevering', f.episode.id];
    }
    if (f.title.kind === 'show' && f.season && f.kind === 'season_rating') {
      return ['/series', f.title.id, 'seizoen', f.season];
    }
    return titleLink(f.title);
  });
  protected readonly text = computed(() => {
    const f = this.item();
    return f.comment?.bodyMd ?? f.rating?.review ?? null;
  });
  /** Reactions go on the rating (reviews, scores) or the comment. */
  protected readonly reactTarget = computed(() => {
    const f = this.item();
    if (f.comment) return { kind: 'comments' as const, id: f.comment.id };
    if (f.rating?.review) return { kind: 'ratings' as const, id: f.rating.id };
    return null;
  });
  /** Replies on a review hang under its writer; comments answer in their own thread. */
  protected readonly threadOnUser = computed(() => {
    const f = this.item();
    return f.rating ? f.actor.id : null;
  });

  protected first(name: string): string {
    return name.split(' ')[0];
  }

  protected code(e: EpRef | null | undefined): string {
    return epCodeOf(e);
  }

  protected unfold(): void {
    if (this.item().bundle?.children.length) this.unfolded.set(true);
  }
}
