import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { UserRef } from '../../core/api/models';
import { CurrentGroup } from '../../core/auth/current-group';
import { type FilmRec } from '../data/film-records';
import { FilmListState } from './film-list-state';
import { TMDB, cellOf, scoreCell } from './cells';

export interface MemberView extends UserRef {
  color: string;
}

/** Shared bits of every row: the record, the shown member slots, the members. */
@Directive()
abstract class FilmRowBase {
  readonly rec = input.required<FilmRec>();
  readonly slots = input.required<readonly number[]>();
  readonly members = input.required<readonly MemberView[]>();
  private readonly group = inject(CurrentGroup);
  /** `/films`, or under `/groep/<slug>` on a public group's list. */
  protected readonly filmsPath = computed(() => `${this.group.base()}/films`);

  protected cellAt(slot: number) {
    return cellOf(this.rec(), slot);
  }
}

/** Mobile card: poster, title, meta, then chips for you and your reviewers with data. */
@Component({
  selector: 'app-film-card',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  template: `
    <a
      [routerLink]="[filmsPath(), rec().id]"
      class="flex h-full gap-3 px-4 py-3 shadow-[inset_0_-1px_var(--line)]"
    >
      @if (rec().poster; as p) {
        <img
          class="bg-secondary h-[72px] w-12 shrink-0 rounded-ui object-cover"
          [src]="tmdb + 'w154' + p"
          width="48"
          height="72"
          decoding="async"
          alt=""
        />
      } @else {
        <span class="bg-secondary h-[72px] w-12 shrink-0 rounded-ui"></span>
      }
      <span class="min-w-0 flex-1">
        <span class="block truncate leading-5 font-semibold" data-testid="row-title">{{
          rec().title
        }}</span>
        <span class="text-muted-foreground block truncate text-xs leading-[18px]">
          {{ rec().year }}
          @if (rec().imdb; as imdb) {
            · IMDb {{ imdb.toFixed(1) }}
          }
          @if (rec().comments) {
            · 💬 {{ rec().comments }}
          }
        </span>
        <span class="mt-2 grid auto-rows-[26px] grid-cols-4">
          @for (slot of shown(); track slot) {
            @let m = members()[slot];
            @let cell = cellAt(slot);
            <span class="flex items-center gap-1">
              <span class="fl-avatar" [style.background]="m.color" [attr.title]="m.displayName">{{
                m.initials
              }}</span>
              <span class="fl-cell" [class]="'fl-' + cell.kind" [style.color]="cell.color"
                >{{ cell.text }}
                @if (cell.review) {
                  <i class="fl-dot"></i>
                }
              </span>
            </span>
          }
        </span>
      </span>
    </a>
  `,
})
export class FilmCard extends FilmRowBase {
  protected readonly tmdb = TMDB;
  protected readonly shown = computed(() => {
    const r = this.rec();
    return this.slots().filter((s, i) => i === 0 || FilmListState.hasData(r, s));
  });
}

/** Desktop table row: one constant height, cells share the header's grid columns. */
@Component({
  selector: 'app-film-table-row',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'grid h-full items-center px-4 shadow-[inset_0_-1px_var(--line)] lg:px-8',
    '[style.grid-template-columns]': 'columns()',
  },
  template: `
    <a [routerLink]="[filmsPath(), rec().id]" class="flex min-w-0 items-center gap-3">
      @if (rec().poster; as p) {
        <img
          class="bg-secondary h-12 w-8 shrink-0 rounded-ui object-cover"
          [src]="tmdb + 'w92' + p"
          width="32"
          height="48"
          decoding="async"
          alt=""
        />
      } @else {
        <span class="bg-secondary h-12 w-8 shrink-0 rounded-ui"></span>
      }
      <span class="min-w-0">
        <span class="block truncate font-semibold" data-testid="row-title">{{ rec().title }}</span>
        <span class="text-muted-foreground block truncate text-xs"
          >{{ rec().year }}
          @if (rec().comments) {
            · 💬 {{ rec().comments }}
          }
        </span>
      </span>
    </a>
    @for (slot of slots(); track slot) {
      @let cell = cellAt(slot);
      <span class="fl-cell text-center" [class]="'fl-' + cell.kind" [style.color]="cell.color"
        >{{ cell.text }}
        @if (cell.review) {
          <i class="fl-dot"></i>
        }
      </span>
    }
    @for (cell of aggregates(); track $index) {
      <span class="fl-cell text-center" [class]="'fl-' + cell.kind" [style.color]="cell.color">{{
        cell.text
      }}</span>
    }
  `,
})
export class FilmTableRow extends FilmRowBase {
  readonly columns = input.required<string>();
  readonly reviewersAvg = input<number | null>(null);

  protected readonly tmdb = TMDB;
  protected readonly aggregates = computed(() => {
    const r = this.rec();
    return [
      scoreCell(this.reviewersAvg()),
      scoreCell(r.groupAvg),
      scoreCell(r.imdb),
      { ...scoreCell(null), text: r.mc ? String(r.mc) : '–' },
    ];
  });
}

/** Poster card with a fixed height: at most four reviewer lines, then "+N". */
@Component({
  selector: 'app-film-poster',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <a [routerLink]="[filmsPath(), rec().id]" class="block">
      <span
        class="bg-secondary relative block overflow-hidden rounded-ui"
        [style.height.px]="posterHeight()"
      >
        @if (rec().poster; as p) {
          <img
            class="h-full w-full object-cover"
            [src]="tmdb + 'w342' + p"
            [attr.srcset]="tmdb + 'w185' + p + ' 185w, ' + tmdb + 'w342' + p + ' 342w'"
            sizes="(min-width: 64rem) 140px, 33vw"
            decoding="async"
            alt=""
          />
        } @else {
          <span
            class="text-muted-foreground absolute inset-0 grid place-items-center p-2 text-center text-xs"
            >{{ rec().title }}</span
          >
        }
        @let you = youCell();
        @if (you.kind === 'score') {
          <span class="bg-background/85 absolute top-1.5 left-1.5 rounded px-1 text-xs"
            >{{ youLabel() }} <b [style.color]="you.color">{{ you.text }}</b></span
          >
        }
        @let group = groupCell();
        @if (group.kind === 'score') {
          <b
            class="bg-background/85 absolute top-1.5 right-1.5 rounded px-1 text-xs"
            [style.color]="group.color"
            >{{ group.text }}</b
          >
        }
      </span>
      <span class="mt-2 block truncate text-sm leading-5" data-testid="row-title">{{
        rec().title
      }}</span>
    </a>
    <div class="grid auto-rows-[20px] grid-cols-2 text-xs">
      @for (slot of shown(); track slot) {
        @let m = members()[slot];
        @let cell = cellAt(slot);
        <span class="flex items-center gap-1">
          <span class="fl-avatar" [style.background]="m.color" [attr.title]="m.displayName">{{
            m.initials
          }}</span>
          <span class="fl-cell" [class]="'fl-' + cell.kind" [style.color]="cell.color"
            >{{ cell.text }}
            @if (cell.review) {
              <i class="fl-dot"></i>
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
export class FilmPoster extends FilmRowBase {
  readonly posterHeight = input.required<number>();
  readonly youLabel = input('');

  protected readonly tmdb = TMDB;
  protected readonly youCell = computed(() => cellOf(this.rec(), this.slots()[0] ?? -1));
  protected readonly groupCell = computed(() => scoreCell(this.rec().groupAvg));
  private readonly withData = computed(() => {
    const r = this.rec();
    return this.slots()
      .slice(1)
      .filter((s) => FilmListState.hasData(r, s));
  });
  protected readonly shown = computed(() => {
    const all = this.withData();
    return all.length > 8 ? all.slice(0, 7) : all;
  });
  protected readonly more = computed(() => this.withData().length - this.shown().length);
}

/** Matrix row: everyone in the group, one dense line; the title cell sticks left. */
@Component({
  selector: 'app-film-matrix-row',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'grid h-full items-center text-sm shadow-[inset_0_-1px_var(--line)]',
    '[style.grid-template-columns]': 'columns()',
  },
  template: `
    <a
      [routerLink]="[filmsPath(), rec().id]"
      class="bg-background sticky left-0 z-[1] truncate px-2 leading-7"
      data-testid="row-title"
      >{{ rec().title }}</a
    >
    <span class="text-muted-foreground text-center">{{ rec().year }}</span>
    @for (slot of slots(); track slot) {
      @let cell = cellAt(slot);
      <span class="fl-cell text-center" [class]="'fl-' + cell.kind" [style.color]="cell.color"
        >{{ cell.text }}
        @if (cell.review) {
          <i class="fl-dot"></i>
        }
      </span>
    }
    @for (cell of aggregates(); track $index) {
      <span class="fl-cell text-center" [class]="'fl-' + cell.kind" [style.color]="cell.color">{{
        cell.text
      }}</span>
    }
  `,
})
export class FilmMatrixRow extends FilmRowBase {
  readonly columns = input.required<string>();
  readonly reviewersAvg = input<number | null>(null);

  protected readonly aggregates = computed(() => {
    const r = this.rec();
    return [
      scoreCell(this.reviewersAvg()),
      scoreCell(r.groupAvg),
      scoreCell(r.imdb),
      { ...scoreCell(null), text: r.mc ? String(r.mc) : '–' },
    ];
  });
}

/** A row whose data isn't in yet. */
@Component({
  selector: 'app-film-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full px-4 py-2 lg:px-8', 'data-testid': 'skeleton-row' },
  template: `<div class="skeleton h-full rounded-ui"></div>`,
})
export class FilmSkeleton {}
