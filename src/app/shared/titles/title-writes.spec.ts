import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import type { MyTitle } from '../../core/api/models';
import { Notifier } from '../../core/notify/notifier';
import { TitleWrites, myTitleOf, withState } from './title-writes';

const mine = (over: Partial<MyTitle> = {}): MyTitle => ({ ...myTitleOf(7, null), ...over });

function setup(invoke: () => Promise<unknown>) {
  const notifier = { error: vi.fn(), success: vi.fn(), undoable: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      { provide: Api, useValue: { invoke: vi.fn(invoke) } },
      { provide: Notifier, useValue: notifier },
      { provide: TranslocoService, useValue: { translate: (key: string) => key } },
    ],
  });
  const writes = TestBed.inject(TitleWrites);
  const seen: MyTitle[] = [];
  const restore = vi.fn();
  writes.register({ apply: (_id, my) => seen.push(my), hold: () => restore });
  return { writes, notifier, seen, restore };
}

describe('TitleWrites', () => {
  it('patches at once, takes the answer and offers undo', async () => {
    const answer = mine({ a: 'no', undo: 'tok' });
    const { writes, notifier, seen } = setup(() => Promise.resolve(answer));
    const previous = mine();
    const optimistic = withState(previous, { a: 'no' });

    await writes.setState(7, { a: 'no' }, optimistic, previous);

    expect(seen).toEqual([optimistic, answer]);
    expect(writes.changed()).toEqual({ titleId: 7, my: answer });
    expect(notifier.undoable).toHaveBeenCalledWith(
      'writes.saved',
      'writes.undo',
      expect.any(Function),
    );
  });

  it('puts the listeners back and says so when the write fails', async () => {
    const { writes, notifier, restore } = setup(() => Promise.reject(new Error('down')));
    const previous = mine({ w: true });

    const result = await writes.setState(
      7,
      { w: false },
      withState(previous, { w: false }),
      previous,
    );

    expect(result).toBeNull();
    expect(restore).toHaveBeenCalledOnce();
    expect(writes.changed()).toEqual({ titleId: 7, my: previous });
    expect(notifier.error).toHaveBeenCalledWith('writes.failed');
  });

  it('stops telling a listener once it unregisters', async () => {
    const { writes } = setup(() => Promise.resolve(mine()));
    const apply = vi.fn();
    const stop = writes.register({ apply });
    stop();
    await writes.log(7, { mode: 'unchanged' });
    expect(apply).not.toHaveBeenCalled();
  });
});
