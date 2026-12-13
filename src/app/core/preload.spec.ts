import { TestBed } from '@angular/core/testing';
import { Api } from './api/api';
import { getList } from './api/fn/lists/get-list';
import { Preload } from './preload';

describe('Preload', () => {
  let preload: Preload;
  const invoke = vi.fn();

  beforeEach(() => {
    invoke.mockReset();
    invoke.mockImplementation((_fn, params: { id: number }) =>
      Promise.resolve({ id: params.id, n: invoke.mock.calls.length }),
    );
    TestBed.configureTestingModule({ providers: [{ provide: Api, useValue: { invoke } }] });
    preload = TestBed.inject(Preload);
  });

  it('hands the route call to the page once, then calls again', async () => {
    const started = preload.start(getList, { id: 1 });
    expect(preload.take(getList, { id: 1 })).toBe(started);
    await preload.take(getList, { id: 1 });
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it('matches params regardless of key order or undefined keys', () => {
    const started = preload.start(getList, { id: 1, x: undefined } as { id: number });
    expect(preload.take(getList, { id: 1 })).toBe(started);
  });

  it('peeks the result for the first render, also after the page took the call', async () => {
    const started = preload.start(getList, { id: 2 });
    expect(preload.peek(getList, { id: 2 })).toBeUndefined();
    await started;
    void preload.take(getList, { id: 2 });
    expect(preload.peek(getList, { id: 2 })).toEqual({ id: 2, n: 1 });
  });

  it("doesn't let an earlier visit's result stand in for a new one", async () => {
    await preload.start(getList, { id: 3 });
    void preload.take(getList, { id: 3 });
    void preload.start(getList, { id: 3 });
    expect(preload.peek(getList, { id: 3 })).toBeUndefined();
  });
});
