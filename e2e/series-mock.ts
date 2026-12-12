import type { Route } from '@playwright/test';
import type { SeriesSnapshot, UserRef } from '../src/app/series/data/series-models';
import {
  type WorldShow,
  members,
  seriesOverlay,
  seriesSnapshot,
  seriesWorld,
  showDetail,
} from './series-fixture';

export const NOT_SERIES = Symbol('not-series');

export interface SeriesContext {
  meId: number | null;
  pins: number[];
  ifNoneMatch: string | undefined;
}

/** The M4 series endpoints over a seeded world of fictional shows. */
export class SeriesMock {
  readonly people: UserRef[];
  readonly world: WorldShow[];
  snapshot: SeriesSnapshot;

  constructor(base: UserRef[]) {
    this.people = members(base);
    this.world = seriesWorld(this.people);
    this.snapshot = seriesSnapshot(this.world, this.people);
  }

  show(id: number): WorldShow | undefined {
    return this.world.find((s) => s.id === id);
  }

  dispatch(
    method: string,
    path: string,
    _body: Record<string, unknown>,
    ctx: SeriesContext,
  ): unknown | ((route: Route) => Promise<void>) | typeof NOT_SERIES {
    let m: RegExpMatchArray | null;
    if (method === 'GET' && /^\/groups\/[^/]+\/shows$/.test(path)) {
      const etag = `W/"shows-${this.snapshot.version}"`;
      if (ctx.ifNoneMatch === etag) {
        return (route: Route) => route.fulfill({ status: 304, headers: { ETag: etag } });
      }
      return (route: Route) => route.fulfill({ json: this.snapshot, headers: { ETag: etag } });
    }
    if (method === 'GET' && /^\/groups\/[^/]+\/shows\/me$/.test(path)) {
      return seriesOverlay(ctx.pins);
    }
    if (method === 'GET' && (m = path.match(/^\/shows\/(\d+)$/))) {
      const show = this.show(Number(m[1]));
      return show ? showDetail(show, ctx.meId) : NOT_SERIES;
    }
    return NOT_SERIES;
  }
}
