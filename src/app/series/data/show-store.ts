import type { HttpContext } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { getShowOverlay } from '../../core/api/fn/series/get-show-overlay';
import type { ShowOverlay } from '../../core/api/models';
import { GroupListStore } from '../../shared/data/group-list-store';
import { type ProgressFields, type SeriesOp, type SeriesSnapshot } from './series-models';
import { type ShowRec, hydrateShows, withShowOp } from './show-records';

/**
 * The group's series list: the shared snapshot plus your overlay, see `GroupListStore`. Series
 * writes answer with your progress or series op, which patch your slot in place.
 */
@Injectable({ providedIn: 'root' })
export class ShowStore extends GroupListStore<SeriesSnapshot, ShowOverlay, ShowRec> {
  protected readonly kind = 'shows';
  protected readonly schema = 2;

  readonly genres = signal<Readonly<Record<string, string>>>({});
  readonly networks = signal<Readonly<Record<string, string>>>({});

  protected snapshotUrl(slug: string): string {
    return `/api/v1/groups/${encodeURIComponent(slug)}/shows`;
  }

  protected fetchOverlay(slug: string, context: HttpContext): Promise<ShowOverlay> {
    return this.api.invoke(getShowOverlay, { slug }, context);
  }

  protected hydrate(snapshot: SeriesSnapshot, viewerId: number | null) {
    this.genres.set(snapshot.genres);
    // the list only needs names; logos are for the show page
    this.networks.set(
      Object.fromEntries(Object.entries(snapshot.networks).map(([id, n]) => [id, n.name])),
    );
    return hydrateShows(snapshot, viewerId);
  }

  /** Your new series op for one show, in place. */
  patchMine(showId: number, op: Omit<SeriesOp, 'u'>): void {
    const me = this.auth.me();
    const slot = this.viewerSlot();
    if (me && slot >= 0) {
      this.patch(showId, (r) => withShowOp(r, slot, { ...op, u: me.id }));
    }
  }

  /** Your new progress on one show (check-in, status), keeping the rest of your op. */
  patchProgress(showId: number, p: ProgressFields): void {
    const slot = this.viewerSlot();
    if (slot >= 0) {
      this.patch(showId, (r) => {
        const progress = r.p.slice();
        progress[slot] = p.text || p.seen ? p : null;
        return { ...r, p: progress };
      });
    }
  }

  private patch(showId: number, change: (r: ShowRec) => ShowRec): void {
    this.records.update((list) => list.map((r) => (r.id === showId ? change(r) : r)));
  }
}
