import { Injectable, computed, inject, resource } from '@angular/core';
import { Api } from '../../core/api/api';
import { getGroup } from '../../core/api/fn/groups/get-group';
import type { UserRef } from '../../core/api/models';
import { CurrentGroup } from '../../core/auth/current-group';
import { apiContext } from '../../core/http/api-context';
import { valueOr } from '../../core/resource';

/** The people you can @mention: the members of your group (loaded once per group). */
@Injectable({ providedIn: 'root' })
export class GroupMembers {
  private readonly api = inject(Api);
  private readonly group = inject(CurrentGroup);

  private readonly res = resource({
    params: () => this.group.slug() ?? undefined,
    loader: ({ params }) =>
      this.api.invoke(getGroup, { slug: params }, apiContext({ quiet: true })),
  });

  readonly list = computed<readonly UserRef[]>(() => valueOr(this.res, null)?.members ?? []);

  /** Matches on username or display name, best first. */
  search(query: string, exceptId: number | null, limit = 6): UserRef[] {
    const q = query.toLowerCase();
    return this.list()
      .filter((u) => u.id !== exceptId)
      .map((u) => {
        const user = u.username.toLowerCase();
        const name = u.displayName.toLowerCase();
        const rank = user.startsWith(q)
          ? 0
          : name.startsWith(q)
            ? 1
            : name.includes(` ${q}`)
              ? 2
              : -1;
        return { u, rank };
      })
      .filter((x) => x.rank >= 0)
      .sort((a, b) => a.rank - b.rank || a.u.displayName.localeCompare(b.u.displayName))
      .slice(0, limit)
      .map((x) => x.u);
  }
}
