import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Avatar } from '../../shared/ui/avatar';
import type { StoryCard } from './yir-cards';

/**
 * A card's words and extras (bars, chips, award rows, faces), at story size or the smaller share
 * size. With `anon`, other members' names and faces stay out.
 */
@Component({
  selector: 'app-story-card',
  imports: [Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @let c = card();
    <div class="label text-white/70!" [style.font-size.px]="small() ? 9 : null">
      {{ c.kicker }}
    </div>
    <div
      class="h-display mt-2 leading-none"
      [class]="small() ? 'text-2xl' : big().length > 14 ? 'text-4xl' : 'text-5xl'"
      data-testid="story-big"
    >
      {{ big() }}
    </div>
    @if (smallText()) {
      <div class="leading-snug" [class]="small() ? 'mt-1.5 text-[11px]' : 'mt-3 text-lg'">
        {{ smallText() }}
      </div>
    }
    @if (c.extra && !(anon() && c.extra.kind === 'rows')) {
      <div [class]="small() ? 'mt-2' : 'mt-4'">
        @switch (c.extra.kind) {
          @case ('bars') {
            <div class="flex items-end gap-1" [class]="small() ? 'h-10' : 'h-16'">
              @for (v of c.extra.values; track $index) {
                <div class="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <div
                    class="w-full rounded-t"
                    [class]="$index === c.extra.hi ? 'bg-white' : 'bg-white/35'"
                    [style.height.%]="(v / barMax()) * 100"
                  ></div>
                  @if (!small()) {
                    <span class="text-[9px] text-white/60">{{ c.extra.labels[$index] }}</span>
                  }
                </div>
              }
            </div>
          }
          @case ('chips') {
            <div class="flex flex-wrap gap-1.5">
              @for (item of c.extra.items; track $index) {
                <span
                  class="rounded-full bg-white/15 px-2 py-0.5"
                  [class]="small() ? 'text-[10px]' : 'text-sm'"
                  >{{ item }}</span
                >
              }
            </div>
          }
          @case ('rows') {
            <div class="space-y-2">
              @for (r of c.extra.rows; track r.label) {
                <div class="flex items-center gap-2" [class]="small() ? 'text-[11px]' : 'text-sm'">
                  <app-avatar
                    [initials]="r.user.initials"
                    [seed]="r.user.id"
                    [color]="r.user.color"
                    [size]="small() ? 16 : 22"
                  />
                  <span class="text-white/70">{{ r.label }}</span>
                  <b class="ml-auto">{{ r.value }}</b>
                </div>
              }
            </div>
          }
        }
      </div>
    }
    @if (c.who?.length && !anon()) {
      <div class="mt-4 flex -space-x-2">
        @for (u of c.who; track u.id) {
          <app-avatar
            [initials]="u.initials"
            [seed]="u.id"
            [color]="u.color"
            [size]="small() ? 20 : 30"
            [name]="u.displayName"
          />
        }
      </div>
    }
  `,
})
export class StoryCardView {
  readonly card = input.required<StoryCard>();
  /** Names of group members off (sharing). */
  readonly anon = input(false);
  /** The share preview's smaller type. */
  readonly small = input(false);

  protected readonly big = computed(() =>
    this.anon() ? (this.card().anon?.big ?? this.card().big) : this.card().big,
  );
  protected readonly smallText = computed(() =>
    this.anon() ? (this.card().anon?.small ?? this.card().small) : this.card().small,
  );
  protected readonly barMax = computed(() => {
    const extra = this.card().extra;
    return extra?.kind === 'bars' ? Math.max(1, ...extra.values) : 1;
  });
}
