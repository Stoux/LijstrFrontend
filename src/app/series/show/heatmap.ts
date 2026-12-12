import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { type HeatView, heatView, seriesHeat } from '../calc/series-display';
import type { HeatCell, SeasonInfo } from '../data/series-models';
import type { PersonView } from './show-view';

const CELL_H = 38;
const CELL_W = 40;

interface HeatLine {
  key: string;
  label: string;
  isMe: boolean;
  color: string | null;
  initials: string;
  progress: string;
  stopped: boolean;
  imdb: boolean;
  cells: { n: number | null; v: HeatView }[];
}

/**
 * "Wie vond wat": person × season, plus the series column and an IMDb row. Cell = fill for the
 * episodes seen, colour = score (else thumbs, else grey), number in italics when calculated,
 * dot = review. Names stay outside the scroll box; on mobile the Serie column comes first.
 * Plain elements only, so 15+ seasons for 15+ people stay cheap.
 */
@Component({
  selector: 'app-show-heatmap',
  imports: [TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ng-container *transloco="let t; prefix: 'series.show.heat'">
      <div class="mb-3 flex items-end justify-between gap-3">
        <h2 class="h-display text-2xl whitespace-nowrap">{{ t('title') }}</h2>
        <span class="text-muted-foreground hidden text-right text-xs sm:block">{{
          t('legend')
        }}</span>
      </div>
      <div class="-mx-4 flex gap-2 lg:mx-0" data-testid="heatmap">
        <div class="flex w-[92px] shrink-0 flex-col gap-1 pl-4 lg:w-[120px] lg:pl-0">
          <div class="h-7"></div>
          @for (line of lines(); track line.key) {
            <div class="flex min-w-0 items-center gap-1.5" [style.height.px]="cellH">
              @if (line.imdb) {
                <span class="rounded bg-[#f5c518] px-1.5 py-0.5 text-[10px] font-bold text-black"
                  >IMDb</span
                >
              } @else {
                <span class="fl-avatar size-[22px]! text-[9px]!" [style.background]="line.color">{{
                  line.initials
                }}</span>
                <span class="truncate text-sm" [class.font-semibold]="line.isMe">{{
                  line.isMe ? t('you') : line.label
                }}</span>
              }
            </div>
          }
        </div>
        <div class="min-w-0 flex-1 overflow-x-auto pr-4 lg:pr-0" data-testid="heatmap-scroll">
          <div
            class="grid gap-1"
            [style.grid-template-columns]="
              'repeat(' + columns().length + ', minmax(' + cellW + 'px, 1fr))'
            "
            [style.min-width.px]="columns().length * (cellW + 4)"
          >
            @for (col of columns(); track col.key) {
              @if (col.n === null) {
                <div class="label flex h-7 items-center justify-center tracking-normal!">
                  {{ t('series') }}
                </div>
              } @else {
                <button
                  type="button"
                  class="label flex h-7 items-center justify-center"
                  [class.opacity-60]="col.ahead"
                  [class.text-primary]="open() === col.n"
                  (click)="season.emit(col.n)"
                >
                  S{{ col.n }}
                </button>
              }
            }
            @for (line of lines(); track line.key) {
              @for (c of line.cells; track $index) {
                <button
                  type="button"
                  class="bg-surface-2 relative grid place-items-center overflow-hidden rounded-[3px]"
                  [style.height.px]="cellH"
                  [class.opacity-45]="c.v.empty"
                  [style.outline]="line.isMe && !c.v.empty ? '2px solid var(--foreground)' : null"
                  [style.outline-offset.px]="-2"
                  [disabled]="c.n === null"
                  (click)="c.n !== null && season.emit(c.n)"
                >
                  @if (!c.v.empty) {
                    <span
                      class="absolute inset-y-0 left-0"
                      [style.width.%]="c.v.fill"
                      [style.background]="c.v.colour"
                    ></span>
                    @if (c.v.text) {
                      <span
                        class="num relative text-[11px] leading-none font-bold"
                        [class.italic]="c.v.italic"
                        [style.opacity]="c.v.dim ? 0.75 : 1"
                        [style.color]="c.v.dark ? '#0c0b0d' : 'var(--foreground)'"
                        >{{ c.v.text }}</span
                      >
                    }
                  }
                  @if (c.v.review) {
                    <span class="absolute top-1 right-1 size-2 rounded-full bg-white shadow"></span>
                  }
                </button>
              }
            }
          </div>
        </div>
      </div>
    </ng-container>
  `,
})
export class ShowHeatmap {
  readonly people = input.required<readonly PersonView[]>();
  readonly seasons = input.required<readonly SeasonInfo[]>();
  readonly imdbCells = input<readonly HeatCell[] | null>(null);
  readonly imdbSeries = input<number | null>(null);
  /** Your last season; seasons after it get dimmed headers. 0 = nothing, 999 = all. */
  readonly reach = input(999);
  readonly serieFirst = input(false);
  readonly open = input<number | null>(null);
  readonly season = output<number>();

  protected readonly cellH = CELL_H;
  protected readonly cellW = CELL_W;

  protected readonly columns = computed(() => {
    const seasons = this.seasons().map((s) => ({
      key: `s${s.n}`,
      n: s.n as number | null,
      ahead: s.n > this.reach(),
    }));
    const serie = { key: 'serie', n: null, ahead: false };
    return this.serieFirst() ? [serie, ...seasons] : [...seasons, serie];
  });

  protected readonly lines = computed<HeatLine[]>(() => {
    const seasons = this.seasons();
    const first = this.serieFirst();
    const place = (cells: { n: number | null; v: HeatView }[], serie: HeatView) =>
      first ? [{ n: null, v: serie }, ...cells] : [...cells, { n: null, v: serie }];
    const byN = (cells: readonly HeatCell[] | null) => new Map((cells ?? []).map((c) => [c.n, c]));

    const lines: HeatLine[] = this.people()
      .filter((p) => p.started || p.s != null)
      .map((p) => {
        const cells = byN(p.cells);
        return {
          key: `u${p.user.id}`,
          label: p.user.displayName.split(' ')[0],
          isMe: p.isMe,
          color: p.color,
          initials: p.user.initials,
          progress: p.p.text ?? '',
          stopped: p.p.status === 'stopped',
          imdb: false,
          cells: place(
            seasons.map((s) => ({ n: s.n, v: heatView(cells.get(s.n) ?? null) })),
            seriesHeat(p.s, p.sx),
          ),
        };
      });
    const imdb = byN(this.imdbCells());
    if (imdb.size || this.imdbSeries() != null) {
      lines.push({
        key: 'imdb',
        label: 'IMDb',
        isMe: false,
        color: null,
        initials: '',
        progress: '',
        stopped: false,
        imdb: true,
        cells: place(
          seasons.map((s) => {
            const c = imdb.get(s.n);
            return {
              n: s.n,
              v: heatView(c ? { score: c.score, k: 1, seenPct: 100, review: false } : null),
            };
          }),
          seriesHeat(this.imdbSeries(), true),
        ),
      });
    }
    return lines;
  });
}
