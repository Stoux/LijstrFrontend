import { Injectable, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import { deleteWatch } from '../../core/api/fn/my-titles/delete-watch';
import { logTitle } from '../../core/api/fn/my-titles/log-title';
import { setTitleState } from '../../core/api/fn/my-titles/set-title-state';
import { undo } from '../../core/api/fn/my-titles/undo';
import type { LogRequest, MyTitle, Op, StateRequest } from '../../core/api/models';
import { apiContext } from '../../core/http/api-context';
import { Notifier } from '../../core/notify/notifier';
import { FilmStore } from './film-store';

export interface TitleChange {
  titleId: number;
  my: MyTitle;
}

/** What a state write will make of your title (fields left out or null stay as they are). */
export function withState(my: MyTitle, body: StateRequest): MyTitle {
  return {
    ...my,
    a: body.a ?? my.a,
    w: body.w ?? my.w,
    noScoreOk: body.noScoreOk ?? my.noScoreOk,
  };
}

/** A MyTitle good enough for an optimistic patch, from what a list knows (your op). */
export function myTitleOf(titleId: number, op: Op | null): MyTitle {
  return {
    titleId,
    a: op?.a ?? 'none',
    w: !!op?.w,
    noScoreOk: !!op?.noScoreOk,
    rating:
      op?.s !== null && op?.s !== undefined
        ? { id: 0, s: op.s, spoiler: false, visibility: 'public', at: '' }
        : null,
    earlier: [],
    watches: [],
  };
}

/**
 * Every write on your own opinions: patch at once, send, take the server's answer, offer undo
 * (the token lives 10 minutes); on failure put everything back and say so.
 */
@Injectable({ providedIn: 'root' })
export class TitleWrites {
  private readonly api = inject(Api);
  private readonly store = inject(FilmStore);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);

  /** The last change per title, for screens holding their own copy (the title page). */
  readonly changed = signal<TitleChange | null>(null);

  setState(
    titleId: number,
    body: StateRequest,
    optimistic: MyTitle | null,
    previous: MyTitle | null = null,
  ): Promise<MyTitle | null> {
    return this.write(titleId, optimistic, previous, () =>
      this.api.invoke(setTitleState, { id: titleId, body }, apiContext({ quiet: true })),
    );
  }

  log(titleId: number, body: LogRequest, previous: MyTitle | null = null): Promise<MyTitle | null> {
    return this.write(titleId, null, previous, () =>
      this.api.invoke(logTitle, { id: titleId, body }, apiContext({ quiet: true })),
    );
  }

  deleteWatch(titleId: number, watchId: number, previous: MyTitle | null): Promise<MyTitle | null> {
    return this.write(titleId, null, previous, () =>
      this.api.invoke(deleteWatch, { id: watchId }, apiContext({ quiet: true })),
    );
  }

  async undo(titleId: number, token: string): Promise<void> {
    const my = await this.api.invoke(undo, { token });
    this.apply(titleId, my);
    this.notifier.success(this.t('writes.undone'));
  }

  private async write(
    titleId: number,
    optimistic: MyTitle | null,
    previous: MyTitle | null,
    call: () => Promise<MyTitle>,
  ): Promise<MyTitle | null> {
    const before = this.store.recordById(titleId);
    if (optimistic) {
      this.apply(titleId, optimistic);
    }
    try {
      const my = await call();
      this.apply(titleId, my);
      const token = my.undo;
      if (token) {
        this.notifier.undoable(this.t('writes.saved'), this.t('writes.undo'), () => {
          void this.undo(titleId, token);
        });
      }
      return my;
    } catch {
      if (before) {
        this.store.restore(before);
      }
      if (previous) {
        this.changed.set({ titleId, my: previous });
      }
      this.notifier.error(this.t('writes.failed'));
      return null;
    }
  }

  private apply(titleId: number, my: MyTitle): void {
    this.store.patchMine(titleId, my);
    this.changed.set({ titleId, my });
  }

  private t(key: string): string {
    return this.transloco.translate(key);
  }
}
