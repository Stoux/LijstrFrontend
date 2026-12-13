import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import type { UserRef } from '../../core/api/models';
import { CurrentGroup } from '../../core/auth/current-group';
import { Language } from '../../core/i18n/i18n';
import { FilmStore } from '../../films/data/film-store';
import { A_YES, F_WANT } from '../../shared/data/member-ops';
import { TMDB } from '../../shared/ui/tmdb';
import { movienightScope } from '../movienight-scope';

const POSTERS = 4;

interface Pick {
  id: number;
  title: string;
  poster: string | null;
  /** Everyone who wants it (you first), none of them saw it. */
  wanters: UserRef[];
}

/**
 * Home's "Samen kijken" (prototype dashboard): films you and others want and none of you saw,
 * most wanters first, from the films list's want flags. Samen kijken itself picks the people.
 */
@Component({
  selector: 'app-home-together',
  imports: [RouterLink, TranslocoDirective],
  providers: [movienightScope],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (picks().length) {
      <section
        *transloco="let t; prefix: 'movienight.home'"
        class="bg-card rounded-card border p-4"
        data-testid="home-together"
      >
        <div class="flex items-center justify-between">
          <h2 class="font-semibold">🍿 {{ t('title') }}</h2>
          <a routerLink="/samen-kijken" class="label hover:text-foreground">{{ t('open') }}</a>
        </div>
        <div class="mt-3 grid grid-cols-4 gap-2">
          @for (p of picks(); track p.id) {
            <a
              [routerLink]="['/film', p.id]"
              class="bg-secondary block aspect-[2/3] overflow-hidden rounded-ui"
              [attr.title]="p.title"
            >
              @if (p.poster) {
                <img
                  class="h-full w-full object-cover"
                  [src]="tmdb + 'w154' + p.poster"
                  [alt]="p.title"
                  loading="lazy"
                />
              } @else {
                <span
                  class="text-muted-foreground grid h-full place-items-center p-1 text-center text-[10px]"
                  >{{ p.title }}</span
                >
              }
            </a>
          }
        </div>
        <p class="text-muted-foreground mt-2 text-xs" data-testid="home-together-who">
          {{ t('who', { names: names(t('you')) }) }}
        </p>
      </section>
    }
  `,
})
export class HomeTogether {
  private readonly store = inject(FilmStore);
  private readonly group = inject(CurrentGroup);
  private readonly lang = inject(Language).current;
  protected readonly tmdb = TMDB;

  protected readonly picks = computed<Pick[]>(() => {
    const me = this.store.viewerSlot();
    const members = this.store.members();
    if (me < 0) return [];
    const picks: Pick[] = [];
    for (const r of this.store.records()) {
      if (!(r.f[me] & F_WANT) || r.a[me] === A_YES) continue;
      const slots = members.map((_, slot) => slot).filter((s) => r.f[s] & F_WANT);
      // only what the others who want it didn't see either, and at least one other
      if (slots.length < 2 || slots.some((s) => r.a[s] === A_YES)) continue;
      const wanters = [me, ...slots.filter((s) => s !== me)].map((s) => members[s]);
      picks.push({ id: r.id, title: r.title, poster: r.poster, wanters });
    }
    return picks
      .sort((a, b) => b.wanters.length - a.wanters.length || b.id - a.id)
      .slice(0, POSTERS);
  });

  /** "Jij, Daan en Fleur" for the first pick: you, then the others' first names. */
  protected names(you: string): string {
    const others = (this.picks()[0]?.wanters ?? [])
      .slice(1)
      .map((u) => u.displayName.split(' ')[0]);
    return new Intl.ListFormat(this.lang(), { type: 'conjunction' }).format([you, ...others]);
  }

  constructor() {
    effect(() => {
      const slug = this.group.slug();
      if (slug) untracked(() => void this.store.open(slug, true).catch(() => undefined));
    });
  }
}
