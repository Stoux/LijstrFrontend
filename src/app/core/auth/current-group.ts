import { Injectable, type Signal, computed, inject, signal } from '@angular/core';
import type { Group, GroupRef } from '../api/models';
import { Auth } from './auth';

/** The group the screens show. Launch UI = one group (no switcher): your first. */
@Injectable({ providedIn: 'root' })
export class CurrentGroup {
  private readonly auth = inject(Auth);

  readonly group: Signal<GroupRef | null> = computed(() => this.auth.me()?.groups[0] ?? null);
  readonly slug = computed(() => this.group()?.slug ?? null);
  /** Prefix for list and title links: '' in the app, `/groep/<slug>` on a public group's pages. */
  readonly base: Signal<string> = signal('');
  /** A public group's read-only lists: no links into the app (title page, log flow). */
  readonly isPublic: boolean = false;
}

/**
 * A public group's pages (`/groep/:slug/...`): the group comes from the URL, set by the route's
 * host component. Provided on that route in place of `CurrentGroup`.
 */
@Injectable()
export class PublicGroup extends CurrentGroup {
  /** The whole group as `GET /groups/{slug}` gave it (members, public, enabled parts). */
  readonly detail = signal<Group | null>(null);
  override readonly group = computed<GroupRef | null>(() => {
    const g = this.detail();
    return g ? { id: g.id, slug: g.slug, name: g.name } : null;
  });
  override readonly base = computed(() => `/groep/${this.detail()?.slug ?? ''}`);
  override readonly isPublic = true;
}

/** A visitor's `/`, `/films` and `/series`: the launch group's public lists at the app's URLs. */
@Injectable()
export class VisitorGroup extends PublicGroup {
  override readonly base = computed(() => '');
}
