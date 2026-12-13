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
import {
  lucideBookmark,
  lucideCheck,
  lucideChevronDown,
  lucideRepeat,
  lucideX,
} from '@ng-icons/lucide';
import { TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { Language } from '../../core/i18n/i18n';
import { formatScore } from '../../shared/calc/scores';
import { ImportHintLine } from '../../shared/ui/import-hint';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';
import { epCode, hoursLeft } from '../calc/series-display';
import type { Answer, Bar, Ep, MyShow, ShowStatus } from '../data/series-models';
import { SeasonBar } from '../ui/season-bar';

const MONTH = 30 * 86_400_000;

export type EntryAnswer = Answer | 'want' | '';

/**
 * Your own line on a show: the quick answers when Lijstr knows nothing, else where you are with
 * the next episode one tap away, the stop / rewatch confirms and the status menu.
 */
@Component({
  selector: 'app-show-progress-card',
  imports: [
    RouterLink,
    NgIcon,
    TranslocoDirective,
    TranslocoPipe,
    HlmButtonImports,
    HlmDropdownMenuImports,
    SeasonBar,
    ShortDatePipe,
    ImportHintLine,
  ],
  providers: [
    provideIcons({ lucideBookmark, lucideCheck, lucideChevronDown, lucideRepeat, lucideX }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ng-container *transloco="let t; prefix: 'series.show.mine'">
      @if (started()) {
        <div class="mb-3 flex flex-wrap gap-2">
          <button
            hlmBtn
            variant="secondary"
            size="sm"
            type="button"
            [hlmDropdownMenuTrigger]="statusMenu"
            data-testid="status-menu"
          >
            {{ t('status.' + statusKey()) }} <ng-icon name="lucideChevronDown" size="12" />
          </button>
          <ng-template #statusMenu>
            <hlm-dropdown-menu class="w-64">
              @for (s of statuses; track s) {
                <button hlmDropdownMenuItem type="button" (triggered)="pickStatus(s)">
                  <span class="flex flex-col items-start">
                    <span>{{ t('status.' + s) }}</span>
                    <span class="text-muted-foreground text-[11px]">{{
                      t('statusHint.' + s)
                    }}</span>
                  </span>
                </button>
              }
            </hlm-dropdown-menu>
          </ng-template>
          @if (done() && !me()?.run) {
            <button
              hlmBtn
              variant="secondary"
              size="sm"
              type="button"
              (click)="rewatchAsk.set(true)"
            >
              <ng-icon name="lucideRepeat" size="13" /> {{ t('rewatch') }}
            </button>
          }
        </div>
      }

      <div
        class="card max-w-xl p-3 lg:backdrop-blur-xl"
        style="background: color-mix(in oklab, var(--surface) 88%, transparent)"
        data-testid="progress-card"
      >
        @if (me()?.hint; as h) {
          <div class="mb-3 border-b pb-3 text-sm" data-testid="hint-card">
            <div class="text-primary font-semibold"><app-import-hint [hint]="h" /></div>
            @if (h.comment) {
              <p class="mt-1 italic">“{{ h.comment }}”</p>
            }
            <p class="text-muted-foreground mt-1 text-xs">{{ 'importHint.card' | transloco }}</p>
          </div>
        }
        @if (me(); as me) {
          @if (asked() && !stopAsk()) {
            <div class="mb-3 flex flex-wrap items-center gap-2 border-b pb-3 text-sm">
              <span class="min-w-48 flex-1">{{ t('quiet', { n: quietMonths() }) }}</span>
              <button
                hlmBtn
                variant="secondary"
                size="sm"
                type="button"
                (click)="status.emit('watching')"
              >
                {{ t('stillWatching') }}
              </button>
              <button
                hlmBtn
                variant="secondary"
                size="sm"
                type="button"
                (click)="stopAsk.set(true)"
              >
                {{ t('yesStopped') }}
              </button>
            </div>
          }

          @if (rewatchAsk() && !me.run) {
            <div class="mb-3 space-y-2 border-b pb-3">
              <div class="text-sm">
                <b>{{ t('rewatchAsk') }}</b>
                <div class="text-muted-foreground text-xs">{{ t('rewatchText') }}</div>
              </div>
              <div class="flex gap-2">
                <button
                  hlmBtn
                  variant="secondary"
                  size="sm"
                  type="button"
                  class="flex-1"
                  (click)="rewatchAsk.set(false)"
                >
                  {{ t('cancel') }}
                </button>
                <button
                  hlmBtn
                  size="sm"
                  type="button"
                  class="flex-1"
                  (click)="rewatchAsk.set(false); rewatch.emit(true)"
                >
                  <ng-icon name="lucideRepeat" size="12" /> {{ t('rewatchStart') }}
                </button>
              </div>
            </div>
          }

          @if (me.run; as run) {
            <div class="mb-3 border-b pb-3" data-testid="rewatch-line">
              <div class="flex items-center gap-3">
                <div class="min-w-0 flex-1 text-sm">
                  <b
                    >↻
                    {{
                      t('rewatchAt', {
                        at: run.progress.last ? code(run.progress.last) : t('justStarted'),
                      })
                    }}</b
                  >
                  <span class="text-muted-foreground"> · {{ run.progress.pct }}%</span>
                </div>
                @if (run.progress.next; as n) {
                  <button
                    hlmBtn
                    size="sm"
                    type="button"
                    class="shrink-0"
                    (click)="checkin.emit({ ep: n, run: true })"
                  >
                    <ng-icon name="lucideCheck" size="14" /> {{ code(n) }}
                  </button>
                }
              </div>
              <button type="button" class="chip mt-2" (click)="rewatch.emit(false)">
                {{ t('rewatchStop') }}
              </button>
            </div>
          }

          @if (started()) {
            @if (me.progress.status === 'stopped' && !stopAsk()) {
              <div class="flex items-center gap-3">
                <div class="min-w-0 flex-1">
                  <div class="text-sm">
                    <b class="text-bad">{{ t('stoppedAt', { at: code(me.progress.last) }) }}</b>
                    <span class="text-muted-foreground"> · {{ t('notInUpNext') }}</span>
                  </div>
                  <app-season-bar class="mt-1.5" [bars]="bars()" [widths]="widths()" [height]="6" />
                  <a
                    class="link mt-2 inline-block text-xs"
                    [routerLink]="['/series', me.titleId, 'loggen']"
                    [queryParams]="{ stop: 1 }"
                    data-testid="stop-log"
                    >{{ t('whyStopped') }}</a
                  >
                </div>
                <button
                  hlmBtn
                  variant="secondary"
                  size="sm"
                  type="button"
                  (click)="status.emit(null)"
                >
                  {{ t('resume') }}
                </button>
              </div>
            } @else if (done()) {
              <div [class.opacity-70]="!!me.run">
                <div class="text-sm">
                  <b>{{ me.run ? t('firstTimeDone') : t('done') }}</b>
                  @if (me.progress.lastAt) {
                    <span class="text-muted-foreground">
                      · {{ me.progress.lastAt | shortDate: language.current() }}</span
                    >
                  }
                </div>
                <app-season-bar class="mt-1.5" [bars]="bars()" [widths]="widths()" [height]="6" />
                @if (!me.rating?.s) {
                  <div class="mt-3 border-t pt-3 text-sm" data-testid="rate-ask">
                    <b>{{ t('whatDidYouThink') }}</b>
                    <div class="text-muted-foreground text-xs">
                      {{
                        calculated() !== null
                          ? t('calculatedFrom', { s: calculatedText() })
                          : t('nothingToCalculate')
                      }}
                    </div>
                    <a
                      hlmBtn
                      size="sm"
                      class="mt-2"
                      [routerLink]="['/series', me.titleId, 'loggen']"
                      data-testid="rate-show"
                      >{{ t('rate') }}</a
                    >
                  </div>
                }
              </div>
            } @else if (me.progress.tier === 'partial') {
              <div class="text-sm">
                <b>{{ t('vague') }}</b>
              </div>
              <div class="text-muted-foreground mt-0.5 text-xs">{{ t('vagueText') }}</div>
              <button type="button" class="link mt-2 text-sm" (click)="entry.emit('')">
                {{ t('fillIn') }}
              </button>
            } @else {
              <div class="flex items-center gap-3">
                <div class="min-w-0 flex-1">
                  <div class="text-sm">
                    <b>{{ t('youAt', { at: me.progress.text }) }}</b>
                    <span class="text-muted-foreground">
                      · {{ me.progress.pct }}% · {{ t('hoursLeft', { n: hours() }) }}</span
                    >
                  </div>
                  <app-season-bar class="mt-1.5" [bars]="bars()" [widths]="widths()" [height]="6" />
                </div>
                @if (me.progress.next; as n) {
                  <button
                    hlmBtn
                    size="sm"
                    type="button"
                    class="shrink-0"
                    data-testid="checkin-next"
                    (click)="checkin.emit({ ep: n, run: false })"
                  >
                    <ng-icon name="lucideCheck" size="14" /> {{ code(n) }}
                  </button>
                }
              </div>
            }
          } @else if (me.a === 'unsure') {
            <div class="text-sm">
              <b>{{ t('unsure') }}</b>
            </div>
            <div class="text-muted-foreground mt-0.5 text-xs">{{ t('unsureText') }}</div>
            <button type="button" class="link mt-2 text-sm" (click)="entry.emit('')">
              {{ t('fillIn') }}
            </button>
          } @else if (me.a === 'no') {
            <div class="flex items-center gap-3">
              <div class="min-w-0 flex-1 text-sm">
                <b>{{ t('notSeen') }}</b>
                <span class="text-muted-foreground">
                  · {{ t('episodes', { n: me.progress.aired, h: totalHours() }) }}</span
                >
              </div>
              <button hlmBtn size="sm" type="button" class="shrink-0" (click)="begin.emit()">
                {{ t('begin') }}
              </button>
            </div>
            <button type="button" class="link mt-2 text-sm" (click)="entry.emit('')">
              {{ t('partlyFillIn') }}
            </button>
          } @else {
            <div class="text-sm" data-testid="seen-question">
              <b>{{ t('seenIt') }}</b>
              <span class="text-muted-foreground">
                · {{ t('episodes', { n: me.progress.aired, h: totalHours() }) }}</span
              >
            </div>
            @if (groupLine(); as g) {
              <div class="text-muted-foreground mt-0.5 text-xs">{{ g }}</div>
            }
            <div class="mt-3 flex gap-1.5">
              <button
                hlmBtn
                size="sm"
                type="button"
                class="flex-1 px-2!"
                (click)="entry.emit('yes')"
              >
                <ng-icon name="lucideCheck" size="13" /> {{ t('yes') }}
              </button>
              <button
                hlmBtn
                variant="secondary"
                size="sm"
                type="button"
                class="flex-[1.4] px-2! whitespace-nowrap"
                (click)="entry.emit('unsure')"
              >
                ? {{ t('dontKnow') }}
              </button>
              <button
                hlmBtn
                variant="secondary"
                size="sm"
                type="button"
                class="flex-1 px-2!"
                (click)="entry.emit('no')"
              >
                <ng-icon name="lucideX" size="13" /> {{ t('no') }}
              </button>
              <button
                hlmBtn
                variant="secondary"
                size="sm"
                type="button"
                class="flex-1 px-2!"
                (click)="entry.emit('want')"
              >
                <ng-icon name="lucideBookmark" size="13" /> {{ t('want') }}
              </button>
            </div>
          }

          @if (stopAsk() && started()) {
            <div class="mt-3 space-y-3 border-t pt-3" data-testid="stop-confirm">
              <div class="text-sm">
                <b>{{ t('stopAsk', { at: code(me.progress.last) }) }}</b>
                <div class="text-muted-foreground text-xs">{{ t('stopText') }}</div>
              </div>
              <div class="flex gap-2">
                <button
                  hlmBtn
                  variant="secondary"
                  size="sm"
                  type="button"
                  class="flex-1"
                  (click)="stopAsk.set(false)"
                >
                  {{ t('cancel') }}
                </button>
                <button
                  hlmBtn
                  size="sm"
                  type="button"
                  class="flex-1"
                  (click)="stopAsk.set(false); status.emit('stopped')"
                >
                  {{ t('stop') }}
                </button>
              </div>
            </div>
          }
        }
      </div>
    </ng-container>
  `,
})
export class ShowProgressCard {
  readonly me = input.required<MyShow | null>();
  readonly bars = input<Bar[]>([]);
  readonly widths = input<number[] | undefined>(undefined);
  readonly runtime = input<number | null>(null);
  /** Your calculated series score (mean of your seasons), for "Wat vond je ervan?". */
  readonly calculated = input<number | null>(null);
  readonly groupLine = input<string | null>(null);

  readonly checkin = output<{ ep: Ep; run: boolean }>();
  readonly status = output<ShowStatus | null>();
  readonly rewatch = output<boolean>();
  readonly entry = output<EntryAnswer>();
  /** "Begin: S1E1 gezien" */
  readonly begin = output<void>();

  protected readonly language = inject(Language);
  protected readonly statuses: ShowStatus[] = ['watching', 'stopped', 'archived'];
  protected readonly stopAsk = signal(false);
  protected readonly rewatchAsk = signal(false);

  protected readonly started = computed(() => {
    const p = this.me()?.progress;
    return !!p && (p.seen > 0 || (!!p.text && p.tier !== 'partial'));
  });
  protected readonly done = computed(() => this.me()?.progress.tier === 'done');
  protected readonly asked = computed(() => this.me()?.progress.status === 'asked');
  protected readonly statusKey = computed(() => {
    const s = this.me()?.progress.status;
    return s === 'stopped' || s === 'archived' ? s : s === 'finished' ? 'archived' : 'watching';
  });
  protected readonly quietMonths = computed(() => {
    const at = this.me()?.progress.lastAt;
    return at ? Math.max(3, Math.round((Date.now() - Date.parse(at)) / MONTH)) : 3;
  });
  protected readonly hours = computed(() => {
    const me = this.me();
    return me ? hoursLeft(me.progress, this.runtime()) : 0;
  });
  protected readonly totalHours = computed(() => {
    const me = this.me();
    return me ? Math.round((me.progress.aired * (this.runtime() || 45)) / 60) : 0;
  });
  protected readonly calculatedText = computed(() => formatScore(this.calculated()));

  protected code(ep: Ep | null | undefined): string {
    return epCode(ep);
  }

  protected pickStatus(s: ShowStatus): void {
    if (s === 'stopped' && this.me()?.progress.status !== 'stopped') {
      this.stopAsk.set(true);
    } else {
      this.status.emit(s);
    }
  }
}
