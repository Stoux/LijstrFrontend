import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  numberAttribute,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import { getPerson } from '../../core/api/fn/films/get-person';
import type { PersonPage as Person, TitleHit } from '../../core/api/models';
import { CurrentGroup } from '../../core/auth/current-group';
import { apiContext } from '../../core/http/api-context';
import { valueOr } from '../../core/resource';
import { average, formatScore, scoreColor } from '../../shared/calc/scores';
import { FilmStore } from '../data/film-store';
import { TitleHits, hitKey } from '../data/title-hits';
import { HitCard } from '../hits/hit-views';
import { TMDB } from '../list/cells';

interface Credit {
  hit: TitleHit;
  roles: string[];
  groupAvg: number | null;
}

/** How many of the rest of the filmography to show. */
const REST = 28;

const JOBS: Record<string, string> = {
  Director: 'director',
  Writer: 'writer',
  Screenplay: 'writer',
  Producer: 'producer',
  'Original Music Composer': 'music',
  'Director of Photography': 'camera',
};

/**
 * A person (live TMDB credits): what of theirs is on our list, with the group's and your score,
 * then the rest of the filmography to discover and add.
 */
@Component({
  selector: 'app-person-page',
  imports: [RouterLink, TranslocoDirective, HitCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'films.person'" class="max-w-5xl px-4 pt-6 pb-12 lg:px-8">
      @if (unavailable()) {
        <p class="text-muted-foreground py-10 text-center" role="alert" data-testid="person-off">
          {{ notFound() ? t('notFound') : t('off') }}
        </p>
      } @else if (person(); as p) {
        <header class="flex items-end gap-4">
          @if (p.profile) {
            <img
              class="w-24 shrink-0 rounded-ui object-cover shadow-xl lg:w-32"
              [src]="tmdb + 'w185' + p.profile"
              width="128"
              height="192"
              alt=""
            />
          } @else {
            <span class="bg-secondary h-36 w-24 shrink-0 rounded-ui"></span>
          }
          <div class="min-w-0">
            @if (knownFor(); as k) {
              <div class="label">{{ t('known.' + k) }}</div>
            }
            <h1 class="h-display text-4xl lg:text-5xl">{{ p.name }}</h1>
            <div class="mt-2 flex flex-wrap gap-2 text-xs">
              <span class="chip" data-testid="person-ours">{{
                t('ours', { n: ours().length })
              }}</span>
              <span class="chip">{{ t('seenByYou', { n: seenByYou() }) }}</span>
              @if (oursAvg(); as avg) {
                <span class="chip"
                  >{{ t('groupAvg') }}
                  <b class="ml-1" [style.color]="color(avg)">{{ format(avg) }}</b></span
                >
              }
            </div>
          </div>
        </header>
        @if (p.bio) {
          <button
            type="button"
            class="text-muted-foreground mt-4 block max-w-3xl text-left text-sm"
            [class.line-clamp-4]="!bioOpen()"
            (click)="bioOpen.set(!bioOpen())"
          >
            {{ p.bio }}
          </button>
        }

        @if (ours().length) {
          <section class="mt-8" data-testid="person-on-list">
            <h2 class="h-display mb-3 text-2xl">{{ t('onList') }}</h2>
            <ul class="divide-y">
              @for (c of ours(); track key(c.hit)) {
                <li class="flex items-center gap-3 py-2.5" data-testid="person-credit">
                  <a
                    [routerLink]="['/film', c.hit.id]"
                    class="flex min-w-0 flex-1 items-center gap-3"
                  >
                    @if (c.hit.poster) {
                      <img
                        class="h-16 w-11 shrink-0 rounded-ui object-cover"
                        [src]="tmdb + 'w92' + c.hit.poster"
                        alt=""
                        loading="lazy"
                      />
                    } @else {
                      <span class="bg-secondary h-16 w-11 shrink-0 rounded-ui"></span>
                    }
                    <span class="min-w-0">
                      <span class="block truncate font-semibold">{{ c.hit.title }}</span>
                      <span class="text-muted-foreground block truncate text-xs">
                        {{ c.hit.year }} · {{ rolesText(c, t) }}
                      </span>
                    </span>
                  </a>
                  @if (c.groupAvg; as avg) {
                    <span class="text-right text-xs">
                      <span class="text-muted-foreground block">{{ t('group') }}</span>
                      <b [style.color]="color(avg)">{{ format(avg) }}</b>
                    </span>
                  }
                  <span class="w-10 text-right text-xs">
                    <span class="text-muted-foreground block">{{ t('you') }}</span>
                    @if (c.hit.mine?.s; as s) {
                      <b [style.color]="color(s)">{{ format(s) }}</b>
                    } @else {
                      <span class="text-faint">–</span>
                    }
                  </span>
                </li>
              }
            </ul>
          </section>
        }

        @if (rest().length) {
          <section class="mt-10" data-testid="person-rest">
            <h2 class="h-display mb-3 text-2xl">{{ t('rest') }}</h2>
            <div class="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-6">
              @for (c of rest(); track key(c.hit)) {
                <app-hit-card [hit]="c.hit" />
              }
            </div>
          </section>
        }
      } @else {
        <div class="space-y-3" aria-busy="true">
          <div class="skeleton h-36 w-2/3"></div>
          <div class="skeleton h-64"></div>
        </div>
      }
    </div>
  `,
})
export class PersonPage {
  readonly tmdbId = input.required({ transform: numberAttribute });

  private readonly api = inject(Api);
  private readonly store = inject(FilmStore);
  private readonly hits = inject(TitleHits);
  private readonly group = inject(CurrentGroup);
  protected readonly tmdb = TMDB;
  protected readonly bioOpen = signal(false);

  protected readonly loaded = resource({
    params: () => this.tmdbId(),
    loader: ({ params }) =>
      this.api.invoke(
        getPerson,
        { tmdbId: params },
        apiContext({ inline: ['service_unavailable', 'not_found'] }),
      ),
  });
  protected readonly person = computed(() => valueOr(this.loaded, null as Person | null));
  private readonly status = computed(() => {
    const error = this.loaded.error();
    const http = error instanceof HttpErrorResponse ? error : error?.cause;
    return http instanceof HttpErrorResponse ? http.status : null;
  });
  protected readonly unavailable = computed(() => this.status() !== null);
  protected readonly notFound = computed(() => this.status() === 404);

  /** One entry per title: cast and crew credits merged. */
  private readonly credits = computed<Credit[]>(() => {
    const byKey = new Map<string, Credit>();
    const avgOf = new Map(this.store.records().map((r) => [r.id, r.groupAvg]));
    for (const c of this.person()?.credits ?? []) {
      const key = hitKey(c.title);
      // crew jobs we know become an i18n key (`job:director`), the rest stays as TMDB says
      const job = c.job ? (JOBS[c.job] ? `job:${JOBS[c.job]}` : c.job) : '';
      const role = c.role === 'cast' ? (c.character ?? '') : job;
      const credit = byKey.get(key) ?? {
        hit: c.title,
        roles: [],
        groupAvg: c.title.id ? (avgOf.get(c.title.id) ?? null) : null,
      };
      if (role && !credit.roles.includes(role)) credit.roles.push(role);
      byKey.set(key, credit);
    }
    return [...byKey.values()].sort((a, b) => (b.hit.year ?? 0) - (a.hit.year ?? 0));
  });

  protected readonly ours = computed(() =>
    this.credits().filter((c) => this.hits.onGroupList(c.hit)),
  );
  protected readonly rest = computed(() =>
    this.credits()
      .filter((c) => !this.hits.onGroupList(c.hit))
      .slice(0, REST),
  );
  protected readonly seenByYou = computed(
    () => this.ours().filter((c) => c.hit.mine?.a === 'yes').length,
  );
  protected readonly oursAvg = computed(
    () =>
      average(this.ours().flatMap((c) => (c.groupAvg === null ? [] : [c.groupAvg])))?.value ?? null,
  );
  /** Acting or directing, by what most of the credits are. */
  protected readonly knownFor = computed<'acting' | 'directing' | null>(() => {
    const credits = this.person()?.credits ?? [];
    if (!credits.length) return null;
    const cast = credits.filter((c) => c.role === 'cast').length;
    const directing = credits.filter((c) => c.job === 'Director').length;
    return directing > cast ? 'directing' : 'acting';
  });

  constructor() {
    effect(() => {
      const slug = this.group.slug();
      if (slug) {
        untracked(() => void this.store.open(slug).catch(() => undefined));
      }
    });
  }

  protected rolesText(c: Credit, t: (key: string) => string): string {
    return c.roles.map((r) => (r.startsWith('job:') ? t('job.' + r.slice(4)) : r)).join(', ');
  }

  protected key(hit: TitleHit): string {
    return hitKey(hit);
  }

  protected format(value: number): string {
    return formatScore(value);
  }

  protected color(value: number): string | null {
    return scoreColor(value);
  }
}
