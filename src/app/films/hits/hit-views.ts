import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  computed,
  inject,
  input,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBookmark, lucideCheck, lucidePlus } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import type { TitleHit } from '../../core/api/models';
import { CurrentGroup } from '../../core/auth/current-group';
import { formatScore, scoreColor } from '../../shared/calc/scores';
import { TitleHits, hitKey } from '../data/title-hits';
import { TMDB } from '../list/cells';

const ICONS = { lucideBookmark, lucideCheck, lucidePlus };

/** Shared derived bits of a hit. */
@Directive()
abstract class HitBase {
  readonly hit = input.required<TitleHit>();
  protected readonly hits = inject(TitleHits);
  protected readonly group = inject(CurrentGroup);
  protected readonly tmdb = TMDB;

  protected readonly onList = computed(() => this.hits.onGroupList(this.hit()));
  protected readonly wants = computed(() => this.hits.wants(this.hit()));
  protected readonly busy = computed(() => this.hits.busy().has(hitKey(this.hit())));
  protected readonly mine = computed(() => this.hit().mine?.s ?? null);
  protected readonly seen = computed(() => this.hit().mine?.a === 'yes');

  protected format(value: number): string {
    return formatScore(value);
  }

  protected color(value: number): string | null {
    return scoreColor(value);
  }
}

/** A search result line: poster, title, chips, and seen / Wil zien / add to the group list. */
@Component({
  selector: 'app-hit-row',
  imports: [NgIcon, TranslocoDirective],
  providers: [provideIcons(ICONS)],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex items-center gap-3 py-2.5', 'data-testid': 'hit-row' },
  template: `
    <ng-container *transloco="let t; prefix: 'films.hits'">
      <button
        type="button"
        class="flex min-w-0 flex-1 items-center gap-3 text-left"
        (click)="hits.open(hit())"
      >
        @if (hit().poster) {
          <img
            class="h-16 w-11 shrink-0 rounded-ui object-cover"
            [src]="tmdb + 'w92' + hit().poster"
            alt=""
            loading="lazy"
          />
        } @else {
          <span class="bg-secondary h-16 w-11 shrink-0 rounded-ui"></span>
        }
        <span class="min-w-0">
          <span class="block truncate font-semibold">{{ hit().title }}</span>
          <span class="text-muted-foreground block truncate text-xs">
            {{ hit().year }}
            @if (hit().subtitle; as sub) {
              · {{ sub }}
            }
          </span>
          <span class="mt-1 flex flex-wrap gap-1">
            @if (onList()) {
              <span class="chip chip-on" data-testid="on-list">{{
                t('onList', { group: group.group()?.name })
              }}</span>
            } @else if (!hit().id) {
              <span class="chip">{{ t('notOnLijstr') }}</span>
            }
            @if (mine(); as s) {
              <span class="chip">{{ t('you') }}: {{ format(s) }}</span>
            } @else if (hit().expected; as e) {
              <span class="chip italic" [attr.title]="t('expectedHelp')"
                >{{ t('expected') }} ~{{ format(e) }}</span
              >
            }
          </span>
        </span>
      </button>
      <span class="flex shrink-0 gap-1.5">
        <button
          type="button"
          class="grid size-9 place-items-center rounded-full border"
          [class.border-good]="seen()"
          [class.text-good]="seen()"
          [disabled]="busy()"
          [attr.aria-label]="t('seen')"
          [attr.title]="t('seen')"
          (click)="hits.log(hit())"
        >
          <ng-icon name="lucideCheck" size="15" />
        </button>
        <button
          type="button"
          class="grid size-9 place-items-center rounded-full border"
          [class.text-primary]="wants()"
          [attr.aria-pressed]="wants()"
          [disabled]="busy()"
          [attr.aria-label]="t('want')"
          [attr.title]="t('want')"
          (click)="hits.want(hit())"
        >
          <ng-icon name="lucideBookmark" size="14" />
        </button>
        @if (!onList()) {
          <button
            type="button"
            class="grid size-9 place-items-center rounded-full border"
            [disabled]="busy()"
            [attr.aria-label]="t('add', { group: group.group()?.name })"
            [attr.title]="t('add', { group: group.group()?.name })"
            (click)="hits.addToGroup(hit())"
          >
            <ng-icon name="lucidePlus" size="15" />
          </button>
        }
      </span>
    </ng-container>
  `,
})
export class HitRow extends HitBase {}

/** A discover poster: Verwacht badge, on-the-list marker, add in one tap. */
@Component({
  selector: 'app-hit-card',
  imports: [NgIcon, TranslocoDirective],
  providers: [provideIcons(ICONS)],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0', 'data-testid': 'hit-card' },
  template: `
    <ng-container *transloco="let t; prefix: 'films.hits'">
      <button
        type="button"
        class="bg-secondary relative block aspect-[2/3] w-full overflow-hidden rounded-ui"
        (click)="hits.open(hit())"
      >
        @if (hit().poster) {
          <img
            class="h-full w-full object-cover"
            [src]="tmdb + 'w342' + hit().poster"
            alt=""
            loading="lazy"
          />
        } @else {
          <span
            class="text-muted-foreground absolute inset-0 grid place-items-center p-2 text-center text-xs"
            >{{ hit().title }}</span
          >
        }
        @if (mine(); as s) {
          <b
            class="bg-background/85 absolute top-1.5 right-1.5 rounded px-1 text-xs"
            [style.color]="color(s)"
            >{{ format(s) }}</b
          >
        } @else if (score(); as s) {
          <b
            class="bg-background/85 absolute top-1.5 right-1.5 rounded px-1 text-xs"
            [style.color]="color(s)"
            data-testid="hit-score"
            >{{ format(s) }}</b
          >
        } @else if (hit().expected; as e) {
          <span
            class="bg-background/85 absolute top-1.5 right-1.5 rounded px-1 text-xs font-bold italic"
            [style.color]="color(e)"
            [attr.title]="t('expectedHelp')"
            >~{{ format(e) }}</span
          >
        }
        @if (onList() && markOnList()) {
          <span
            class="bg-primary absolute inset-x-0 bottom-0 py-0.5 text-center text-[10px] font-semibold text-white"
            >{{ t('onListShort') }}</span
          >
        }
      </button>
      <div class="mt-1.5 flex items-start gap-1">
        <div class="min-w-0 flex-1">
          <div class="truncate text-sm leading-5">{{ hit().title }}</div>
          <div class="text-muted-foreground truncate text-[11px]">
            {{ note() || hit().year }}
          </div>
        </div>
        @if (!onList()) {
          <button
            type="button"
            class="text-muted-foreground hover:text-foreground shrink-0 p-0.5"
            [disabled]="busy()"
            [attr.aria-label]="t('add', { group: group.group()?.name })"
            [attr.title]="t('add', { group: group.group()?.name })"
            (click)="hits.addToGroup(hit())"
          >
            <ng-icon name="lucidePlus" size="15" />
          </button>
        }
        <button
          type="button"
          class="shrink-0 p-0.5"
          [class.text-primary]="wants()"
          [class.text-muted-foreground]="!wants()"
          [attr.aria-pressed]="wants()"
          [disabled]="busy()"
          [attr.aria-label]="t('want')"
          (click)="hits.want(hit())"
        >
          <ng-icon name="lucideBookmark" size="14" />
        </button>
      </div>
    </ng-container>
  `,
})
export class HitCard extends HitBase {
  /** A real score on the poster when it isn't yours (your reviewers' average). */
  readonly score = input<number | null>(null);
  /** Replaces the year under the title ("2 kijken nu"). */
  readonly note = input<string | null>(null);
  /** "Op de lijst" on the poster; off where everything shown is on the list anyway. */
  readonly markOnList = input(true);
}
