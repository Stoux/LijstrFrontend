import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  resource,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { createList } from '../core/api/fn/lists/create-list';
import { getLists } from '../core/api/fn/lists/get-lists';
import type { ListOverview, ListSummary } from '../core/api/models';
import { CurrentGroup } from '../core/auth/current-group';
import { Preload, preloadedFor } from '../core/preload';
import { valueOr } from '../core/resource';
import { Avatar } from '../shared/ui/avatar';
import { TMDB } from '../shared/ui/tmdb';

/** Lijsten: yours and your group's (old collections imported), plus a new one. */
@Component({
  selector: 'app-lists-page',
  imports: [RouterLink, NgIcon, TranslocoDirective, HlmButtonImports, Avatar],
  providers: [provideIcons({ lucidePlus })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'lists'" class="px-4 pt-4 pb-12 lg:px-8 lg:pt-8">
      <div class="flex items-end gap-3">
        <!-- min-w-0 + wrap: a wider fallback font can't push the page wider than the screen -->
        <div class="min-w-0 flex-1">
          <h1 class="h-display text-4xl break-words lg:text-5xl">{{ t('title') }}</h1>
          <p class="text-muted-foreground mt-1 text-sm">{{ t('intro') }}</p>
        </div>
        <button hlmBtn type="button" class="shrink-0" (click)="openNew()">
          <ng-icon name="lucidePlus" size="16" /> {{ t('new') }}
        </button>
      </div>
      <div class="mt-4 flex gap-2">
        <a class="chip" routerLink="/wil-zien">🔖 {{ t('watchlist') }}</a>
        <a class="chip" routerLink="/samen-kijken">🍿 {{ t('together') }}</a>
        <a class="chip" routerLink="/openstaand">⏳ {{ t('outstanding') }}</a>
      </div>

      @if (lists.isLoading() && !first()) {
        <div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          @for (i of [1, 2, 3]; track i) {
            <div class="skeleton h-36"></div>
          }
        </div>
      } @else {
        @for (sec of sections(); track sec.key) {
          <section class="mt-8" [attr.data-testid]="'lists-' + sec.key">
            <h2 class="label mb-3">{{ t('section.' + sec.key) }}</h2>
            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              @for (l of sec.lists; track l.id) {
                <a
                  [routerLink]="['/lijsten', l.id]"
                  class="bg-card flex gap-4 rounded-card border p-4"
                  data-testid="list-card"
                >
                  <div class="relative h-28 w-24 shrink-0">
                    @for (p of l.posters.slice(0, 3).reverse(); track $index; let i = $index) {
                      <img
                        class="absolute aspect-[2/3] w-16 rounded-ui border-2 object-cover shadow-lg"
                        style="border-color: var(--card)"
                        [style.left.px]="(2 - i) * 14"
                        [style.top.px]="(2 - i) * 3"
                        [src]="tmdb + 'w154' + p"
                        alt=""
                        loading="lazy"
                      />
                    } @empty {
                      <span class="bg-secondary absolute aspect-[2/3] w-16 rounded-ui"></span>
                    }
                  </div>
                  <div class="min-w-0">
                    <div class="font-display text-xl leading-tight">{{ l.name }}</div>
                    <div class="text-muted-foreground mt-1 text-xs">
                      {{ l.count === 1 ? t('count1') : t('count', { n: l.count }) }}
                      @if (l.owner.group; as g) {
                        · {{ g.name }}
                      }
                    </div>
                    @if (l.description) {
                      <p class="text-muted-foreground mt-2 line-clamp-2 text-sm">
                        {{ l.description }}
                      </p>
                    }
                    @if (l.contributors.length) {
                      <div class="mt-2 flex -space-x-1.5">
                        @for (u of l.contributors.slice(0, 5); track u.id) {
                          <app-avatar
                            [initials]="u.initials"
                            [seed]="u.id"
                            [color]="u.color"
                            [size]="18"
                            [name]="u.displayName"
                          />
                        }
                      </div>
                    }
                  </div>
                </a>
              } @empty {
                <p class="text-muted-foreground text-sm">{{ t('empty.' + sec.key) }}</p>
              }
            </div>
          </section>
        }
      }

      @if (newOpen()) {
        <div class="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center">
          <form
            class="bg-surface w-full space-y-3 rounded-t-card border p-5 pb-8 sm:max-w-md sm:rounded-card"
            role="dialog"
            aria-modal="true"
            [attr.aria-label]="t('new')"
            (submit)="$event.preventDefault(); create()"
          >
            <h2 class="h-display text-2xl">{{ t('new') }}</h2>
            <input
              #name
              class="input"
              [placeholder]="t('namePlaceholder')"
              [attr.aria-label]="t('name')"
              [value]="draftName()"
              (input)="draftName.set(name.value)"
            />
            <textarea
              #desc
              class="input"
              rows="2"
              [placeholder]="t('descriptionPlaceholder')"
              [attr.aria-label]="t('description')"
              (input)="draftDescription.set(desc.value)"
            ></textarea>
            <div class="label">{{ t('owner') }}</div>
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="chip"
                [class.chip-on]="!draftGroup()"
                [attr.aria-pressed]="!draftGroup()"
                (click)="draftGroup.set(null)"
              >
                {{ t('ownerMe') }}
              </button>
              @if (group.group(); as g) {
                <button
                  type="button"
                  class="chip"
                  [class.chip-on]="draftGroup() === g.slug"
                  [attr.aria-pressed]="draftGroup() === g.slug"
                  (click)="draftGroup.set(g.slug)"
                >
                  {{ g.name }}
                </button>
              }
            </div>
            <p class="text-muted-foreground text-xs">{{ t('ownerHelp') }}</p>
            <div class="flex gap-2">
              <button
                hlmBtn
                variant="ghost"
                type="button"
                class="flex-1"
                (click)="newOpen.set(false)"
              >
                {{ t('cancel') }}
              </button>
              <button
                hlmBtn
                type="submit"
                class="flex-1"
                [disabled]="!draftName().trim() || saving()"
              >
                {{ t('create') }}
              </button>
            </div>
          </form>
        </div>
      }
    </div>
  `,
})
export class ListsPage {
  private readonly api = inject(Api);
  private readonly preload = inject(Preload);
  private readonly router = inject(Router);
  protected readonly group = inject(CurrentGroup);
  protected readonly tmdb = TMDB;

  protected readonly lists = resource({ loader: () => this.preload.take(getLists, {}) });
  /** What the route preloaded (core/preload.ts), for the first render. */
  protected readonly first = preloadedFor(() => [getLists, {}] as const);
  protected readonly sections = computed(() => {
    const data =
      valueOr(this.lists, null) ?? this.first() ?? ({ mine: [], groups: [] } as ListOverview);
    return [
      { key: 'mine', lists: data.mine },
      { key: 'groups', lists: data.groups },
    ] as { key: string; lists: ListSummary[] }[];
  });

  protected readonly newOpen = signal(false);
  protected readonly draftName = signal('');
  protected readonly draftDescription = signal('');
  protected readonly draftGroup = signal<string | null>(null);
  protected readonly saving = signal(false);

  protected openNew(): void {
    this.draftName.set('');
    this.draftDescription.set('');
    this.draftGroup.set(null);
    this.newOpen.set(true);
  }

  protected async create(): Promise<void> {
    this.saving.set(true);
    try {
      const detail = await this.api.invoke(createList, {
        body: {
          name: this.draftName().trim(),
          description: this.draftDescription().trim() || null,
          group: this.draftGroup(),
        },
      });
      this.newOpen.set(false);
      void this.router.navigate(['/lijsten', detail.list.id]);
    } finally {
      this.saving.set(false);
    }
  }
}
