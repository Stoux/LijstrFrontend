import type { Ensured, JobView, ShowDetail } from '../../src/app/core/api/models';
import type { ApiSession } from './backend';

/**
 * The e2e database starts empty: films and shows come from TMDB by id through
 * `POST /titles/ensure`. Without a TMDB key that answers 503 `tmdb_off`, and the flows skip.
 */
export const FILMS = {
  pulpFiction: { tmdbId: 680, title: 'Pulp Fiction' },
  shawshank: { tmdbId: 278, title: 'The Shawshank Redemption' },
  americanHistoryX: { tmdbId: 73, title: 'American History X' },
  wolfOfWallStreet: { tmdbId: 106646, title: 'The Wolf of Wall Street' },
} as const;

/** Short seasons, ended long ago: stable episode lists. */
export const SHOW = { tmdbId: 1396, title: 'Breaking Bad' } as const;

export interface CatalogFilm {
  id: number;
  title: string;
}

/** Our id for a TMDB film, pulled in when new; null when TMDB is off. */
export async function film(
  session: ApiSession,
  which: (typeof FILMS)[keyof typeof FILMS],
): Promise<CatalogFilm | null> {
  const ensured = await ensure(session, 'movie', which.tmdbId);
  return ensured === null ? null : { id: ensured, title: which.title };
}

async function ensure(
  session: ApiSession,
  kind: 'movie' | 'show',
  tmdbId: number,
): Promise<number | null> {
  try {
    return ((await session.call('POST', '/titles/ensure', { kind, tmdbId })) as Ensured).id;
  } catch (error) {
    if (String(error).includes(': 503 ')) return null;
    throw error;
  }
}

/**
 * Our id for the show with its episodes: ensuring a show only gets its seasons, the
 * `tmdb-episodes` job fills them, so the seed admin runs it and waits. Null when TMDB is off.
 */
export async function showWithEpisodes(admin: ApiSession): Promise<CatalogFilm | null> {
  const id = await ensure(admin, 'show', SHOW.tmdbId);
  if (id === null) return null;
  const hasEpisodes = async () => {
    const detail = (await admin.call('GET', `/shows/${id}`)) as ShowDetail;
    return detail.seasons.some((s) => s.n > 0 && s.episodes > 0);
  };
  if (!(await hasEpisodes())) {
    await admin.call('POST', '/admin/jobs/tmdb-episodes/run').catch((error: unknown) => {
      // 409: already running, waiting is the same
      if (!String(error).includes(': 409 ')) throw error;
    });
    for (let attempt = 0; attempt < 120 && !(await hasEpisodes()); attempt++) {
      const jobs = (await admin.call('GET', '/admin/jobs')) as JobView[];
      const job = jobs.find((j) => j.name === 'tmdb-episodes');
      if (job && !job.running && job.last?.status === 'failed') {
        throw new Error(`tmdb-episodes failed: ${job.last.error ?? '?'}`);
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (!(await hasEpisodes())) throw new Error(`no episodes for ${SHOW.title} after the job`);
  }
  return { id, title: SHOW.title };
}
