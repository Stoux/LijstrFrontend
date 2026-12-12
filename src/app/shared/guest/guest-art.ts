import { Injectable, computed, inject, resource } from '@angular/core';
import { Api } from '../../core/api/api';
import { getFilmSnapshot } from '../../core/api/fn/films/get-film-snapshot';
import { getTitle } from '../../core/api/fn/titles/get-title';
import { LAUNCH_GROUP_SLUG } from '../../core/config';
import { apiContext } from '../../core/http/api-context';
import { valueOr } from '../../core/resource';

const WALL = 32;

/**
 * Pictures for the logged-out pages, from the launch group's list when it's public: a poster
 * wall (landing) and one backdrop (login). A private group gives nothing, the pages keep a glow.
 */
@Injectable({ providedIn: 'root' })
export class GuestArt {
  private readonly api = inject(Api);
  private readonly quiet = apiContext({ quiet: true, noRecovery: true, inline: ['not_found'] });

  private readonly head = resource({
    loader: () =>
      this.api.invoke(getFilmSnapshot, { slug: LAUNCH_GROUP_SLUG, head: 60 }, this.quiet),
  });

  readonly posters = computed(() =>
    (valueOr(this.head, null)?.rows ?? [])
      .map((r) => r.poster)
      .filter((p): p is string => !!p)
      .slice(0, WALL),
  );

  /** The group's favourite among the newest: the login page's backdrop. */
  private readonly favourite = computed(() => {
    const rows = valueOr(this.head, null)?.rows ?? [];
    const rated = rows.filter((r) => r.groupN >= 2 && typeof r.groupAvg === 'number');
    rated.sort((a, b) => (b.groupAvg ?? 0) - (a.groupAvg ?? 0));
    return rated[0]?.id ?? rows[0]?.id ?? null;
  });

  private readonly title = resource({
    params: () => this.favourite() ?? undefined,
    loader: ({ params }) => this.api.invoke(getTitle, { id: params }, this.quiet),
  });

  readonly backdrop = computed(() => valueOr(this.title, null)?.title.backdrop ?? null);
}
