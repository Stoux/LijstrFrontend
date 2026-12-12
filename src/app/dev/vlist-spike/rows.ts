import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { averageCell, averageOf, cellOf, posterOf } from './cells';
import type { TitleRec } from './spike-data';

export interface MemberView {
  id: number;
  name: string;
  initials: string;
  color: string;
}

/** Mobile card: poster, title, meta, then chips for you and the pinned reviewers with data. */
@Component({
  selector: 'app-spike-card',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  template: `
    <div class="flex h-full gap-3 px-4 py-3 shadow-[inset_0_-1px_var(--line)]">
      <a
        [routerLink]="['/dev/lijst', rec().id]"
        class="h-[72px] w-12 shrink-0 rounded-ui"
        [style.background]="poster()"
        [attr.aria-label]="rec().title"
      ></a>
      <div class="min-w-0 flex-1">
        <a
          [routerLink]="['/dev/lijst', rec().id]"
          class="block truncate leading-5 font-semibold"
          data-testid="row-title"
          >{{ rec().title }}</a
        >
        <div class="text-muted-foreground truncate text-xs leading-[18px]">
          {{ rec().year }} · IMDb {{ rec().imdb / 10 }}
          @if (rec().discussion) {
            · 💬 {{ rec().discussion }}
          }
        </div>
        <div class="mt-2 grid auto-rows-[26px] grid-cols-4">
          @for (slot of shown(); track slot) {
            @let m = members()[slot];
            <span class="flex items-center gap-1">
              <span class="vl-avatar" [style.background]="m.color">{{ m.initials }}</span>
              @let cell = cellAt(slot);
              <span class="vl-cell" [class]="'vl-' + cell.kind" [style.color]="cell.color"
                >{{ cell.text }}
                @if (cell.review) {
                  <i class="vl-dot"></i>
                }
              </span>
            </span>
          }
        </div>
        @if (expanded()) {
          <p class="text-muted-foreground py-2 text-sm" data-testid="row-expansion">
            {{ blurb() }}
          </p>
        }
      </div>
      <button
        type="button"
        class="text-muted-foreground self-start px-1 text-xs"
        [attr.aria-expanded]="expanded()"
        aria-label="Expand"
        (click)="toggleExpanded.emit()"
      >
        {{ expanded() ? '▴' : '▾' }}
      </button>
    </div>
  `,
})
export class SpikeCard {
  readonly rec = input.required<TitleRec>();
  readonly slots = input.required<readonly number[]>();
  readonly members = input.required<readonly MemberView[]>();
  readonly expanded = input(false);
  readonly toggleExpanded = output();

  protected readonly poster = computed(() => posterOf(this.rec().id));
  protected readonly shown = computed(() => {
    const r = this.rec();
    return this.slots().filter((s, i) => i === 0 || r.scores[s] || r.flags[s]);
  });
  protected readonly blurb = computed(() =>
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(1 + (this.rec().id % 5)),
  );

  protected cellAt(slot: number) {
    return cellOf(this.rec().scores[slot], this.rec().flags[slot]);
  }
}

/** Desktop table row: one constant height, cells share the header's grid columns. */
@Component({
  selector: 'app-spike-table-row',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'grid h-full items-center px-4 shadow-[inset_0_-1px_var(--line)] lg:px-8',
    '[style.grid-template-columns]': 'columns()',
  },
  template: `
    <a [routerLink]="['/dev/lijst', rec().id]" class="flex min-w-0 items-center gap-3">
      <span class="h-12 w-8 shrink-0 rounded-ui" [style.background]="poster()"></span>
      <span class="min-w-0">
        <span class="block truncate font-semibold" data-testid="row-title">{{ rec().title }}</span>
        <span class="text-muted-foreground block text-xs"
          >{{ rec().year }}
          @if (rec().discussion) {
            · 💬 {{ rec().discussion }}
          }
        </span>
      </span>
    </a>
    @for (slot of slots(); track slot) {
      @let cell = cellAt(slot);
      <span class="vl-cell text-center" [class]="'vl-' + cell.kind" [style.color]="cell.color"
        >{{ cell.text }}
        @if (cell.review) {
          <i class="vl-dot"></i>
        }
      </span>
    }
    @for (cell of aggregates(); track $index) {
      <span class="vl-cell text-center" [class]="'vl-' + cell.kind" [style.color]="cell.color">{{
        cell.text
      }}</span>
    }
  `,
})
export class SpikeTableRow {
  readonly rec = input.required<TitleRec>();
  readonly slots = input.required<readonly number[]>();
  readonly everyone = input.required<readonly number[]>();
  readonly columns = input.required<string>();

  protected readonly poster = computed(() => posterOf(this.rec().id));
  protected readonly aggregates = computed(() =>
    aggregatesOf(this.rec(), this.slots(), this.everyone()),
  );

  protected cellAt(slot: number) {
    return cellOf(this.rec().scores[slot], this.rec().flags[slot]);
  }
}

function aggregatesOf(r: TitleRec, slots: readonly number[], everyone: readonly number[]) {
  return [
    averageCell(averageOf(r, slots.slice(1))),
    averageCell(averageOf(r, everyone)),
    averageCell(r.imdb),
    { ...averageCell(-1), text: r.mc ? String(r.mc) : '–' },
  ];
}

/** Poster card with a fixed height: at most four reviewer lines, then "+N". */
@Component({
  selector: 'app-spike-poster',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <a
      [routerLink]="['/dev/lijst', rec().id]"
      class="relative block rounded-ui"
      [style.height.px]="posterHeight()"
      [style.background]="poster()"
    >
      @let you = youCell();
      @if (you.kind === 'score') {
        <span class="bg-background/80 absolute top-1.5 left-1.5 rounded px-1 text-xs"
          >you <b [style.color]="you.color">{{ you.text }}</b></span
        >
      }
      @let group = groupCell();
      <b
        class="bg-background/80 absolute top-1.5 right-1.5 rounded px-1 text-xs"
        [style.color]="group.color"
        >{{ group.text }}</b
      >
    </a>
    <div class="mt-2 truncate text-sm leading-5" data-testid="row-title">{{ rec().title }}</div>
    <div class="grid auto-rows-[20px] grid-cols-2 text-xs">
      @for (slot of shown(); track slot) {
        @let m = members()[slot];
        <span class="flex items-center gap-1">
          <span class="vl-avatar" [style.background]="m.color">{{ m.initials }}</span>
          @let cell = cellAt(slot);
          <span class="vl-cell" [class]="'vl-' + cell.kind" [style.color]="cell.color"
            >{{ cell.text }}
            @if (cell.review) {
              <i class="vl-dot"></i>
            }
          </span>
        </span>
      }
      @if (more()) {
        <span class="text-muted-foreground">+{{ more() }}</span>
      }
    </div>
  `,
})
export class SpikePoster {
  readonly rec = input.required<TitleRec>();
  readonly slots = input.required<readonly number[]>();
  readonly everyone = input.required<readonly number[]>();
  readonly members = input.required<readonly MemberView[]>();
  readonly posterHeight = input.required<number>();

  protected readonly poster = computed(() => posterOf(this.rec().id));
  protected readonly youCell = computed(() => cellOf(this.rec().scores[0], this.rec().flags[0]));
  protected readonly groupCell = computed(() =>
    averageCell(averageOf(this.rec(), this.everyone())),
  );
  private readonly withData = computed(() => {
    const r = this.rec();
    return this.slots()
      .slice(1)
      .filter((s) => r.scores[s] || r.flags[s]);
  });
  protected readonly shown = computed(() => {
    const all = this.withData();
    return all.length > 8 ? all.slice(0, 7) : all;
  });
  protected readonly more = computed(() => this.withData().length - this.shown().length);

  protected cellAt(slot: number) {
    return cellOf(this.rec().scores[slot], this.rec().flags[slot]);
  }
}

/** Matrix row: everyone in the group, one dense line; the title cell sticks left. */
@Component({
  selector: 'app-spike-matrix-row',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'grid h-full items-center text-sm shadow-[inset_0_-1px_var(--line)]',
    '[style.grid-template-columns]': 'columns()',
  },
  template: `
    <a
      [routerLink]="['/dev/lijst', rec().id]"
      class="bg-background sticky left-0 z-[1] truncate px-2 leading-7"
      data-testid="row-title"
      >{{ rec().title }}</a
    >
    <span class="text-muted-foreground text-center">{{ rec().year }}</span>
    @for (slot of everyone(); track slot) {
      @let cell = cellAt(slot);
      <span
        class="vl-cell text-center"
        data-testid="matrix-cell"
        [class]="'vl-' + cell.kind"
        [style.color]="cell.color"
        >{{ cell.text }}
        @if (cell.review) {
          <i class="vl-dot"></i>
        }
      </span>
    }
    @for (cell of aggregates(); track $index) {
      <span class="vl-cell text-center" [class]="'vl-' + cell.kind" [style.color]="cell.color">{{
        cell.text
      }}</span>
    }
  `,
})
export class SpikeMatrixRow {
  readonly rec = input.required<TitleRec>();
  readonly slots = input.required<readonly number[]>();
  readonly everyone = input.required<readonly number[]>();
  readonly columns = input.required<string>();

  protected readonly aggregates = computed(() =>
    aggregatesOf(this.rec(), this.slots(), this.everyone()),
  );

  protected cellAt(slot: number) {
    return cellOf(this.rec().scores[slot], this.rec().flags[slot]);
  }
}

/** A row whose data isn't in yet: same height as the estimate, nothing to read. */
@Component({
  selector: 'app-spike-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full px-4 py-2 lg:px-8', 'data-testid': 'skeleton-row' },
  template: `<div class="skeleton h-full rounded-ui"></div>`,
})
export class SpikeSkeleton {}
