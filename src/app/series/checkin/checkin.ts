import { Injectable, inject, signal } from '@angular/core';
import { SeriesApi } from '../data/series-api';
import type { CheckinResult, Ep } from '../data/series-models';

export interface CheckinTarget {
  show: { id: number; title: string; poster?: string | null };
  ep: Ep & { name?: string | null };
  /** A rewatch run's episode. */
  run?: boolean;
  /** Put the page back as it was after "Ongedaan". */
  onUndo?: () => void;
}

export interface OpenCheckin extends CheckinTarget {
  result: CheckinResult;
}

/**
 * "SxEy gezien" everywhere (OPEN-QUESTIONS §13): marks it seen right away, on the page you're on,
 * then opens the one shared sheet (👍/👎, reaction, comment, finale). The page hosts
 * `<app-checkin-sheet>`; this holds what it shows.
 */
@Injectable({ providedIn: 'root' })
export class Checkin {
  private readonly api = inject(SeriesApi);

  readonly current = signal<OpenCheckin | null>(null);

  async open(target: CheckinTarget): Promise<CheckinResult> {
    const result = await this.api.checkin(target.ep.id, target.run ? { run: true } : {});
    this.current.set({ ...target, result });
    return result;
  }

  close(): void {
    this.current.set(null);
  }

  async undo(): Promise<void> {
    const open = this.current();
    if (!open) {
      return;
    }
    this.close();
    await this.api.undoWatch(open.result.watchId);
    open.onUndo?.();
  }
}
