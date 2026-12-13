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
import { Router, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { getPerson } from '../../core/api/fn/films/get-person';
import type { PersonPage as Person, TitleHit } from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { CurrentGroup } from '../../core/auth/current-group';
import { Preload, preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { personContext } from '../films.preload';
import { ShowStore } from '../../series/data/show-store';
import { ShowListState } from '../../series/list/show-list-state';
import { average, formatScore, scoreColor } from '../../shared/calc/scores';
import { Avatar } from '../../shared/ui/avatar';
import { FilmStore } from '../data/film-store';
import { TitleHits, hitKey } from '../data/title-hits';
import { HitCard } from '../hits/hit-views';
import { FilmListState } from '../list/film-list-state';
import { TMDB } from '../list/cells';

interface MemberScore {
  id: number;
  initials: string;
  color?: string | null;
  name: string;
  s: number;
}

interface Credit {
  hit: TitleHit;
  roles: string[];
  groupAvg: number | null;
  /** Your reviewers' scores on it (desktop chips). */
  members: MemberScore[];
}

type Kind = 'all' | 'films' | 'series';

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
 * A person (live TMDB credits, films and series): what of theirs is on our lists, with the
 * group's, your reviewers' and your score, then the rest of the filmography to discover and add.
 * Alles / Films / Series filters both; "Filter de lijst" opens the films list on this person.
 */
@Component({
  selector: 'app-person-page',
  imports: [RouterLink, TranslocoDirective, HitCard, Avatar],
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
            @if (listPerson() !== null) {
              <button
                type="button"
                class="label mt-3 underline-offset-4 hover:underline"
                data-testid="person-filter"
                (click)="filterList()"
              >
                {{ t('filterList') }} →
              </button>
            }
          </div>
        </header>
        @if (kinds().length > 1) {
          <div class="mt-5 flex gap-1.5" role="group" [attr.aria-label]="t('kindLabel')">
            @for (k of kinds(); track k) {
              <button
                type="button"
                class="chip"
                [class.chip-on]="kind() === k"
                [attr.aria-pressed]="kind() === k"
                [attr.data-testid]="'person-kind-' + k"
                (click)="kind.set(k)"
              >
                {{ t('kind.' + k) }} <span class="tabular-nums opacity-70">{{ countOf(k) }}</span>
              </button>
            }
          </div>
        }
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
                    [routerLink]="[c.hit.kind === 'show' ? '/series' : '/film', c.hit.id]"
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
                        @if (c.hit.kind === 'show') {
                          {{ t('show') }} ·
                        }
                        {{ c.hit.year }} · {{ rolesText(c, t) }}
                      </span>
                      @if (c.members.length) {
                        <span
                          class="mt-1 hidden flex-wrap gap-1 sm:flex"
                          data-testid="person-members"
                        >
                          @for (m of c.members; track m.id) {
                            <span class="chip gap-1 py-0.5" [attr.title]="m.name">
                              <app-avatar
                                [initials]="m.initials"
                                [seed]="m.id"
                                [color]="m.color"
                                [size]="14"
                                [name]="m.name"
                              />
                              <b [style.color]="color(m.s)">{{ format(m.s) }}</b>
                            </span>
                          }
                        </span>
                      }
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

  private readonly preload = inject(Preload);
  private readonly router = inject(Router);
  private readonly auth = inject(Auth);
  private readonly store = inject(FilmStore);
  private readonly filmState = inject(FilmListState);
  private readonly shows = inject(ShowStore);
  private readonly showState = inject(ShowListState);
  private readonly hits = inject(TitleHits);
  private readonly group = inject(CurrentGroup);
  protected readonly tmdb = TMDB;
  protected readonly bioOpen = signal(false);
  protected readonly kind = signal<Kind>('all');

  protected readonly loaded = resource({
    params: () => this.tmdbId(),
    loader: ({ params }) => this.preload.take(getPerson, { tmdbId: params }, personContext()),
  });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => [getPerson, { tmdbId: this.tmdbId() }] as const);
  protected readonly person = computed(
    () => valueOr(this.loaded, null as Person | null) ?? this.first() ?? null,
  );
  private readonly status = computed(() => {
    const error = this.loaded.error();
    const http = error instanceof HttpErrorResponse ? error : error?.cause;
    return http instanceof HttpErrorResponse ? http.status : null;
  });
  protected readonly unavailable = computed(() => this.status() !== null);
  protected readonly notFound = computed(() => this.status() === 404);

  /** Credits of the kinds you may see (films need `movies`, series `shows`). */
  private readonly allowed = computed(() =>
    (this.person()?.credits ?? []).filter((c) =>
      c.title.kind === 'show' ? this.auth.can('shows') : this.auth.can('movies'),
    ),
  );

  /** One entry per title: cast and crew credits merged. */
  private readonly credits = computed<Credit[]>(() => {
    const byKey = new Map<string, Credit>();
    for (const c of this.allowed()) {
      const key = hitKey(c.title);
      // crew jobs we know become an i18n key (`job:director`), the rest stays as TMDB says
      const job = c.job ? (JOBS[c.job] ? `job:${JOBS[c.job]}` : c.job) : '';
      const role = c.role === 'cast' ? (c.character ?? '') : job;
      const credit = byKey.get(key) ?? this.creditOf(c.title);
      if (role && !credit.roles.includes(role)) credit.roles.push(role);
      byKey.set(key, credit);
    }
    return [...byKey.values()].sort((a, b) => (b.hit.year ?? 0) - (a.hit.year ?? 0));
  });

  protected readonly kinds = computed<Kind[]>(() => {
    const credits = this.credits();
    const films = credits.some((c) => c.hit.kind !== 'show');
    const series = credits.some((c) => c.hit.kind === 'show');
    return films && series ? ['all', 'films', 'series'] : [];
  });

  private readonly shown = computed(() => {
    const kind = this.kinds().length ? this.kind() : 'all';
    return this.credits().filter(
      (c) => kind === 'all' || (kind === 'series') === (c.hit.kind === 'show'),
    );
  });

  protected readonly ours = computed(() =>
    this.shown().filter((c) => this.hits.onGroupList(c.hit)),
  );
  protected readonly rest = computed(() =>
    this.shown()
      .filter((c) => !this.hits.onGroupList(c.hit))
      .slice(0, REST),
  );

  protected countOf(kind: Kind): number {
    return this.credits().filter(
      (c) => kind === 'all' || (kind === 'series') === (c.hit.kind === 'show'),
    ).length;
  }

  /**
   * This person in the films list's person filter. The snapshot keys people by our own id, the
   * page knows the TMDB id: matched by name, only when that's unambiguous.
   */
  protected readonly listPerson = computed<number | null>(() => {
    const name = this.person()?.name;
    if (!name || !this.credits().some((c) => c.hit.kind !== 'show' && this.hits.onGroupList(c.hit)))
      return null;
    const ids = Object.entries(this.store.people())
      .filter(([, n]) => n === name)
      .map(([id]) => Number(id));
    return ids.length === 1 ? ids[0] : null;
  });

  protected filterList(): void {
    const id = this.listPerson();
    if (id === null) return;
    this.filmState.setFilter('person', id);
    void this.router.navigate(['/films']);
  }

  private creditOf(hit: TitleHit): Credit {
    const show = hit.kind === 'show';
    const rec = hit.id ? (show ? this.shows : this.store).recordById(hit.id) : undefined;
    if (!rec) return { hit, roles: [], groupAvg: null, members: [] };
    const members = show ? this.shows.members() : this.store.members();
    const slots = (show ? this.showState : this.filmState).reviewerSlots();
    return {
      hit,
      roles: [],
      groupAvg: rec.groupAvg,
      members: slots.flatMap((slot) => {
        const m = members[slot];
        return m && rec.s[slot]
          ? [
              {
                id: m.id,
                initials: m.initials,
                color: m.color,
                name: m.displayName,
                s: rec.s[slot] / 10,
              },
            ]
          : [];
      }),
    };
  }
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
      if (!slug) return;
      untracked(() => {
        if (this.auth.can('movies')) void this.store.open(slug).catch(() => undefined);
        if (this.auth.can('shows')) void this.shows.open(slug, true).catch(() => undefined);
      });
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
