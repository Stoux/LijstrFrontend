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
import { lucideSmilePlus } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { SocialApi } from '../../social/data/social-api';
import { REACTIONS, type Reaction } from '../../social/data/social-models';

/** The "meer" set behind the fixed row. */
const MORE = [
  '❤️',
  '👍',
  '👎',
  '👏',
  '🙌',
  '🤔',
  '🙄',
  '😍',
  '🥲',
  '😬',
  '💀',
  '🍿',
  '🎬',
  '⭐',
  '💯',
  '🤷',
];

/** Fixed row first (in its order), then free picks by count. */
export function orderReactions(list: readonly Reaction[]): Reaction[] {
  const fixed = REACTIONS as readonly string[];
  return list
    .filter((r) => r.count > 0)
    .sort((a, b) => {
      const ia = fixed.indexOf(a.emoji);
      const ib = fixed.indexOf(b.emoji);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      return b.count - a.count;
    });
}

/** Toggling your own reaction in a list, as the server will answer it. */
export function toggleReaction(list: readonly Reaction[], emoji: string): Reaction[] {
  const current = list.find((r) => r.emoji === emoji);
  if (!current) return [...list, { emoji, count: 1, mine: true }];
  return list
    .map((r) =>
      r.emoji === emoji ? { ...r, mine: !r.mine, count: r.count + (r.mine ? -1 : 1) } : r,
    )
    .filter((r) => r.count > 0);
}

/**
 * Emoji reactions on a review or comment: the ones given as chips (yours highlighted), and a
 * picker with the fixed row plus "meer". Optimistic; the server's answer replaces the list.
 */
@Component({
  selector: 'app-reactions',
  imports: [NgIcon, TranslocoDirective],
  providers: [provideIcons({ lucideSmilePlus })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <ng-container *transloco="let t; prefix: 'thread'">
      @for (r of shown(); track r.emoji) {
        <button
          type="button"
          class="chip px-1.5! py-0! text-[11px]!"
          [class.chip-on]="r.mine"
          [attr.aria-pressed]="r.mine"
          [attr.aria-label]="t('reaction', { emoji: r.emoji, n: r.count })"
          data-testid="reaction"
          [disabled]="readOnly()"
          (click)="toggle(r.emoji)"
        >
          {{ r.emoji }} {{ r.count }}
        </button>
      }
      @if (!readOnly()) {
        <span class="relative inline-flex">
          <button
            type="button"
            class="chip text-muted-foreground px-1.5! py-0! text-[11px]!"
            [attr.aria-label]="t('react')"
            [attr.aria-expanded]="picking()"
            data-testid="react-open"
            (click)="picking.set(!picking()); more.set(false)"
          >
            <ng-icon name="lucideSmilePlus" size="12" />
          </button>
          @if (picking()) {
            <div
              class="bg-popover absolute bottom-full left-0 z-30 mb-1 w-max max-w-[16rem] rounded-card border p-1.5 shadow-lg"
              role="menu"
            >
              <div class="flex flex-wrap gap-1">
                @for (e of fixed; track e) {
                  <button
                    type="button"
                    role="menuitem"
                    class="bg-secondary grid size-8 place-items-center rounded-full text-lg"
                    (click)="pick(e)"
                  >
                    {{ e }}
                  </button>
                }
                @if (more()) {
                  @for (e of extra; track e) {
                    <button
                      type="button"
                      role="menuitem"
                      class="bg-secondary grid size-8 place-items-center rounded-full text-lg"
                      (click)="pick(e)"
                    >
                      {{ e }}
                    </button>
                  }
                } @else {
                  <button type="button" class="link px-1 text-xs" (click)="more.set(true)">
                    {{ t('more') }}
                  </button>
                }
              </div>
            </div>
          }
        </span>
      }
    </ng-container>
  `,
})
export class Reactions {
  readonly target = input.required<'ratings' | 'comments'>();
  readonly targetId = input.required<number>();
  readonly reactions = input<readonly Reaction[] | null | undefined>([]);
  /** Public pages: show what's there, no picking. */
  readonly readOnly = input(false);

  private readonly api = inject(SocialApi);
  protected readonly fixed = REACTIONS;
  protected readonly extra = MORE;
  protected readonly list = linkedSignal<Reaction[]>(() => [...(this.reactions() ?? [])]);
  protected readonly shown = computed(() => orderReactions(this.list()));
  protected readonly picking = signal(false);
  protected readonly more = signal(false);

  protected pick(emoji: string): void {
    this.picking.set(false);
    const mine = this.list().find((r) => r.emoji === emoji)?.mine;
    if (!mine) void this.toggle(emoji);
  }

  protected async toggle(emoji: string): Promise<void> {
    const before = this.list();
    const on = !before.find((r) => r.emoji === emoji)?.mine;
    this.list.set(toggleReaction(before, emoji));
    try {
      this.list.set(await this.api.react(this.target(), this.targetId(), emoji, on));
    } catch (error) {
      this.list.set(before);
      throw error;
    }
  }
}
