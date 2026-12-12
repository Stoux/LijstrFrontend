export type TitleKind = 'movie' | 'show';

/** Where a kind's own page lives: `[TITLE_PATH[kind], id]`. */
export const TITLE_PATH: Record<TitleKind, string> = { movie: '/film', show: '/series' };
