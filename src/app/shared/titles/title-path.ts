export type TitleKind = 'movie' | 'show';

/** Where a kind's own page lives: `[TITLE_PATH[kind], id]`. */
export const TITLE_PATH: Record<TitleKind, string> = { movie: '/film', show: '/series' };

/** A title's page, from a kind in either case (the stats cards send `MOVIE` / `SHOW`). */
export function titleLink(title: { id: number; kind: string }): (string | number)[] {
  return [title.kind.toLowerCase() === 'show' ? TITLE_PATH.show : TITLE_PATH.movie, title.id];
}

export function isShow(title: { kind: string }): boolean {
  return title.kind.toLowerCase() === 'show';
}
