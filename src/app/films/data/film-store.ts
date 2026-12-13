import type { HttpContext } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { getFilmOverlay } from '../../core/api/fn/films/get-film-overlay';
import type { FilmOverlay, FilmSnapshot, Op, ProviderRef } from '../../core/api/models';
import { GroupListStore } from '../../shared/data/group-list-store';
import { today } from '../../shared/data/member-ops';
import { type FilmRec, hydrateFilms } from './film-records';

/** The first paint on a cold start: the most recently active rows, about two screens. */
const HEAD_ROWS = 60;

/**
 * The group's films list: the shared snapshot (ETag-revalidated, cached in IndexedDB) plus your
 * overlay, see `GroupListStore`. Keeps the films' lookups (genres, people, providers) on the side.
 */
@Injectable({ providedIn: 'root' })
export class FilmStore extends GroupListStore<FilmSnapshot, FilmOverlay, FilmRec> {
  protected readonly kind = 'films';
  // 2: rows carry `activity`
  protected readonly schema = 2;

  readonly genres = signal<Readonly<Record<string, string>>>({});
  readonly people = signal<Readonly<Record<string, string>>>({});
  readonly providers = signal<Readonly<Record<string, ProviderRef>>>({});

  protected snapshotUrl(slug: string): string {
    return `/api/v1/groups/${encodeURIComponent(slug)}/films`;
  }

  protected override headUrl(slug: string): string {
    return `${this.snapshotUrl(slug)}?head=${HEAD_ROWS}`;
  }

  protected fetchOverlay(slug: string, context: HttpContext): Promise<FilmOverlay> {
    return this.api.invoke(getFilmOverlay, { slug }, context);
  }

  protected override ownOps(overlay: FilmOverlay): Readonly<Record<string, Op>> {
    return overlay.mine;
  }

  protected override touched(rec: FilmRec): FilmRec {
    const day = today();
    return rec.activity >= day ? rec : { ...rec, activity: day };
  }

  protected hydrate(snapshot: FilmSnapshot, viewerId: number | null) {
    this.genres.set(snapshot.genres);
    this.people.set(snapshot.people);
    this.providers.set(snapshot.providers);
    return hydrateFilms(snapshot, viewerId);
  }
}
