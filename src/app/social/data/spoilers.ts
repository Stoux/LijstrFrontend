import { Injectable, computed, inject, resource } from '@angular/core';
import { Auth } from '../../core/auth/auth';
import { valueOr } from '../../core/resource';
import { SocialApi } from './social-api';
import {
  SPOILER_LEVELS,
  SPOILER_THINGS,
  type SpoilerLevel,
  type SpoilerMatrix,
  type SpoilerPreset,
  type SpoilerSettings,
  type SpoilerThing,
} from './social-models';

type Row = [show: boolean, season: boolean, episode: boolean];

// settings.html: true = hidden past your progress at that level
const ROWS: Record<Exclude<SpoilerPreset, 'custom'>, Record<SpoilerThing, Row>> = {
  strict: {
    stills: [true, true, true],
    titles: [true, true, true],
    plots: [true, true, true],
    comments: [true, true, true],
    reactions: [false, true, true],
    ratings: [false, true, true],
  },
  normal: {
    stills: [false, true, true],
    titles: [false, true, true],
    plots: [false, true, true],
    comments: [true, true, true],
    reactions: [false, false, false],
    ratings: [false, false, false],
  },
  none: {
    stills: [false, false, false],
    titles: [false, false, false],
    plots: [false, false, false],
    comments: [false, false, false],
    reactions: [false, false, false],
    ratings: [false, false, false],
  },
};

export const PRESETS: Exclude<SpoilerPreset, 'custom'>[] = ['strict', 'normal', 'none'];

export function presetMatrix(preset: Exclude<SpoilerPreset, 'custom'>): SpoilerMatrix {
  const rows = ROWS[preset];
  const levels = (r: Row) => ({ show: r[0], season: r[1], episode: r[2] });
  return {
    stills: levels(rows.stills),
    titles: levels(rows.titles),
    plots: levels(rows.plots),
    comments: levels(rows.comments),
    reactions: levels(rows.reactions),
    ratings: levels(rows.ratings),
  };
}

/** Which preset a matrix is, or `custom` when it matches none. */
export function presetOf(matrix: SpoilerMatrix): SpoilerPreset {
  return (
    PRESETS.find((p) => {
      const m = presetMatrix(p);
      return SPOILER_THINGS.every((t) => SPOILER_LEVELS.every((l) => m[t][l] === matrix[t][l]));
    }) ?? 'custom'
  );
}

export function toggled(
  matrix: SpoilerMatrix,
  thing: SpoilerThing,
  level: SpoilerLevel,
): SpoilerMatrix {
  return { ...matrix, [thing]: { ...matrix[thing], [level]: !matrix[thing][level] } };
}

/**
 * Your spoiler settings, for the client-side gating (contract: gating stays in the client).
 * Until they load, and when they can't, the "normal" preset (the default).
 */
@Injectable({ providedIn: 'root' })
export class SpoilerPrefs {
  private readonly api = inject(SocialApi);
  private readonly auth = inject(Auth);

  private readonly res = resource({
    params: () => this.auth.me()?.id,
    loader: () => this.api.spoilers(),
  });
  readonly settings = computed<SpoilerSettings>(
    () => valueOr(this.res, null) ?? { preset: 'normal', matrix: presetMatrix('normal') },
  );

  /** Hide `thing` at `level` for something past your progress? */
  hides(thing: SpoilerThing, level: SpoilerLevel): boolean {
    return this.settings().matrix[thing]?.[level] ?? true;
  }

  /** After saving in Settings. */
  set(settings: SpoilerSettings): void {
    this.res.set(settings);
  }
}
