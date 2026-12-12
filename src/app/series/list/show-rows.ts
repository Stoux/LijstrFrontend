import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { CurrentGroup } from '../../core/auth/current-group';
import { TMDB, scoreCell } from '../../films/list/cells';
import type { MemberView } from '../../films/list/film-rows';
import { epCode } from '../calc/series-display';
import { type ShowRec, hasShowData } from '../data/show-records';
import { SeasonBar } from '../ui/season-bar';
import { showCellOf } from './show-cells';

/** Row texts, translated once by the page (rows stay free of the i18n machinery). */
export interface RowTexts {
  status: Record<string, string>;
  /** "{{n}} seizoenen" / "1 seizoen" */
  seasons: (n: number) => string;
  /** "S2E10 op 20 nov" */
  next: (code: string, date: string) => string;
  avg: string;
}

@Directive()
abstract class ShowRowBase {
  readonly rec = input.required<ShowRec>();
  readonly slots = input.required<readonly number[]>();
  readonly members = input.required<readonly MemberView[]>();
  readonly networks = input.required<Readonly<Record<string, string>>>();
  readonly texts = input.required<RowTexts>();

  protected readonly tmdb = TMDB;
  private readonly currentGroup = inject(CurrentGroup);
  /** `/series`, or under `/groep/<slug>` on a public group's list. */
  protected readonly seriesPath = computed(() => `${this.currentGroup.base()}/series`);

  protected cellAt(slot: number) {
    return showCellOf(this.rec(), slot);
  }

  protected readonly networkNames = computed(() =>
    this.rec()
      .networks.map((id) => this.networks()[id])
      .filter(Boolean)
      .join(', '),
  );

  protected readonly nextAir = computed(() => {
    const next = this.rec().nextAir;
    const at = next?.airAt ?? next?.at;
    if (!next || !at) {
      return '';
    }
    const date = new Date(at).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' });
    return this.texts().next(epCode(next), date.replace('.', ''));
  });
}

/** Desktop row: title + meta, then per member the series score, season bar and position. */
@Component({
  selector: 'app-show-table-row',
  imports: [RouterLink, SeasonBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'grid h-full items-center gap-x-3 px-4 shadow-[inset_0_-1px_var(--line)] lg:px-8',
    '[style.grid-template-columns]': 'columns()',
  },
  template: `
    <a [routerLink]="[seriesPath(), rec().id]" class="flex min-w-0 items-center gap-3">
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
      <span class="min-w-0 text-xs leading-[17px]">
        <span class="block truncate text-sm font-semibold" data-testid="row-title">{{
          rec().title
        }}</span>
        <span class="text-muted-foreground block truncate"
          >{{ networkNames() }}{{ networkNames() ? ' · ' : '' }}{{ texts().seasons(rec().seasons) }}
          @if (rec().comments) {
            · 💬 {{ rec().comments }}
          }
        </span>
        <span class="text-muted-foreground block truncate"
          >{{ texts().status[rec().status ?? ''] }}
          @if (nextAir()) {
            · {{ nextAir() }}
          }
        </span>
      </span>
    </a>
    @for (slot of slots(); track slot) {
      @let cell = cellAt(slot);
      <span class="flex min-w-0 flex-col items-center gap-1" data-testid="member-cell">
        <span class="fl-cell" [class]="'fl-' + cell.kind" [style.color]="cell.color"
          >{{ cell.text }}
          @if (cell.review) {
            <i class="fl-dot"></i>
          }
        </span>
        @if (cell.bars; as bars) {
          <app-season-bar class="max-w-20" [bars]="bars" [height]="4" />
        }
        <span
          class="num h-3 text-[10px] leading-3"
          [class.text-bad]="cell.stopped"
          [class.text-muted-foreground]="!cell.stopped"
          >{{ cell.progress }}</span
        >
      </span>
    }
    @for (cell of aggregates(); track $index) {
      <span class="fl-cell text-center" [class]="'fl-' + cell.kind" [style.color]="cell.color">{{
        cell.text
      }}</span>
    }
  `,
})
export class ShowTableRow extends ShowRowBase {
  readonly columns = input.required<string>();
  readonly reviewersAvg = input<number | null>(null);

  protected readonly aggregates = computed(() => {
    const r = this.rec();
    return [scoreCell(this.reviewersAvg()), scoreCell(r.groupAvg), scoreCell(r.imdb)];
  });
}

/** Mobile card: poster, title, meta, then two members per line with score, position and bar. */
@Component({
  selector: 'app-show-card',
  imports: [RouterLink, SeasonBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  template: `
    <a
      [routerLink]="[seriesPath(), rec().id]"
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
          {{ texts().status[rec().status ?? ''] }}
          @if (nextAir()) {
            · {{ nextAir() }}
          }
          @if (rec().groupAvg; as avg) {
            · {{ texts().avg }} <b [style.color]="group().color">{{ group().text }}</b>
          }
        </span>
        <span class="mt-2 grid auto-rows-[34px] grid-cols-2 gap-x-4">
          @for (slot of shown(); track slot) {
            @let m = members()[slot];
            @let cell = cellAt(slot);
            <span class="flex min-w-0 flex-col justify-center gap-1" data-testid="member-cell">
              <span class="flex items-center gap-1.5 text-sm">
                <span class="fl-avatar" [style.background]="m.color" [attr.title]="m.displayName">{{
                  m.initials
                }}</span>
                <span class="fl-cell" [class]="'fl-' + cell.kind" [style.color]="cell.color"
                  >{{ cell.text }}
                  @if (cell.review) {
                    <i class="fl-dot"></i>
                  }
                </span>
                <span
                  class="num ml-auto text-[10px]"
                  [class.text-bad]="cell.stopped"
                  [class.text-muted-foreground]="!cell.stopped"
                  >{{ cell.progress }}</span
                >
              </span>
              @if (cell.bars; as bars) {
                <app-season-bar [bars]="bars" [height]="4" />
              }
            </span>
          }
        </span>
      </span>
    </a>
  `,
})
export class ShowCard extends ShowRowBase {
  protected readonly group = computed(() => scoreCell(this.rec().groupAvg));
  protected readonly shown = computed(() => {
    const r = this.rec();
    return this.slots().filter((s, i) => i === 0 || hasShowData(r, s));
  });
}
