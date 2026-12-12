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

export interface TitleChange {
  titleId: number;
  my: MyTitle;
}

/**
 * Something that shows your state for titles (the films or series list store): it gets every new
 * state, and may hold what it showed before an optimistic patch so a failed write puts it back
 * exactly.
 */
export interface TitleStateListener {
  apply(titleId: number, my: MyTitle): void;
  /** What to run to put the title back as it is now; null when it doesn't show this title. */
  hold?(titleId: number): (() => void) | null;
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
 * Every write on your own opinions, films and series alike (`/titles/{id}/...` takes both): patch
 * at once, send, take the server's answer, offer undo in the undo bar (the token lives 10
 * minutes); on failure put everything back and say so. Stores `register` to hear about changes.
 */
@Injectable({ providedIn: 'root' })
export class TitleWrites {
  private readonly api = inject(Api);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  private readonly listeners = new Set<TitleStateListener>();

  /** The last change, for screens holding their own copy of one title (the title page). */
  readonly changed = signal<TitleChange | null>(null);

  /** Hear about every change; returns the way to stop. */
  register(listener: TitleStateListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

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
    const restores = [...this.listeners].map((l) => l.hold?.(titleId) ?? null);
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
      restores.forEach((restore) => restore?.());
      if (previous) {
        this.changed.set({ titleId, my: previous });
      }
      this.notifier.error(this.t('writes.failed'));
      return null;
    }
  }

  private apply(titleId: number, my: MyTitle): void {
    this.listeners.forEach((l) => l.apply(titleId, my));
    this.changed.set({ titleId, my });
  }

  private t(key: string): string {
    return this.transloco.translate(key);
  }
}
