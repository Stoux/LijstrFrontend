import type { HttpContext } from '@angular/common/http';
import { computed, inject, Injectable, type Signal } from '@angular/core';
import type { ActivatedRouteSnapshot, ResolveFn } from '@angular/router';
import { Api, type ApiFnRequired } from './api/api';

export type ApiFn<P, R> = ApiFnRequired<P, R> & { PATH: string };

/** How long a click holds the old page before the new one opens with its own loading state. */
export const HOLD_MS = 3000;
/** A started call nobody took (params didn't line up) is dropped after this. */
const KEEP_MS = 10_000;

interface Started {
  call: Promise<unknown>;
  done: boolean;
  value?: unknown;
}

/**
 * A page's main data, started by its route before the page opens (Leon, 13 Dec: no two-step
 * pages). The route waits for it, so the old page stays up with the top bar; the page's resource
 * then takes that same call instead of starting its own, and its first render reads the result
 * (`preloaded` input or [peek]). Params that don't line up only cost the hold: the page loads as
 * before.
 */
@Injectable({ providedIn: 'root' })
export class Preload {
  private readonly api = inject(Api);
  private readonly started = new Map<string, Started>();
  /** Taken calls, still there for [peek] (the first render may run after the resource took it). */
  private readonly taken = new Map<string, Started>();

  start<P, R>(fn: ApiFn<P, R>, params: P, context?: HttpContext): Promise<R> {
    const key = keyOf(fn, params);
    const known = this.started.get(key);
    if (known) return known.call as Promise<R>;
    // a new visit: an earlier visit's result mustn't stand in for this one
    this.taken.delete(key);
    const call = this.api.invoke(fn, params, context);
    const entry: Started = { call, done: false };
    // the page reports a failure; the route only waits
    call.then(
      (value) => Object.assign(entry, { done: true, value }),
      () => undefined,
    );
    this.started.set(key, entry);
    setTimeout(() => {
      if (this.started.get(key) === entry) this.started.delete(key);
    }, KEEP_MS);
    return call;
  }

  /** The route's call for these params (once), else a fresh one. */
  take<P, R>(fn: ApiFn<P, R>, params: P, context?: HttpContext): Promise<R> {
    const key = keyOf(fn, params);
    const known = this.started.get(key);
    if (known) {
      this.started.delete(key);
      this.taken.set(key, known);
      setTimeout(() => {
        if (this.taken.get(key) === known) this.taken.delete(key);
      }, KEEP_MS);
      return known.call as Promise<R>;
    }
    return this.api.invoke(fn, params, context);
  }

  /** The route's result for these params when it's in, taken or not. */
  peek<P, R>(fn: ApiFn<P, R>, params: P): R | undefined {
    const key = keyOf(fn, params);
    const known = this.started.get(key) ?? this.taken.get(key);
    return known?.done ? (known.value as R) : undefined;
  }
}

/**
 * Route resolver (as `resolve: { preloaded: ... }`): starts [fn] with the params the page will ask
 * for and holds the navigation until it's in (at most [HOLD_MS]). The data reaches the page as its
 * `preloaded` input, so the first render already has it; `undefined` when it was slow, failed or
 * [params] gave `null`. Runs in the route's injector, so [params] may `inject()`.
 */
export function preload<P, R>(
  fn: ApiFn<P, R>,
  params: (route: ActivatedRouteSnapshot) => P | null,
  context?: () => HttpContext,
): ResolveFn<R | undefined> {
  return (route) => {
    const p = params(route);
    if (p === null) return undefined;
    return held(inject(Preload).start(fn, p, context?.()));
  };
}

/**
 * Route resolver for a page made of parts that each load their own data (home): [start] kicks off
 * their calls through [Preload.start], the navigation holds until all are in (at most [HOLD_MS]),
 * the parts [Preload.peek] for their first render.
 */
export function preloadAll(
  start: (preload: Preload, route: ActivatedRouteSnapshot) => Promise<unknown>[],
): ResolveFn<boolean> {
  return async (route) => {
    await held(Promise.all(start(inject(Preload), route)));
    return true;
  };
}

/**
 * For a page's or part's first render (a field initializer): what its route preloaded for the call
 * [call] builds, following its params; `undefined` for `null` or when nothing was preloaded.
 * Use as `valueOr(resource, null) ?? first()`.
 */
export function preloadedFor<P, R>(
  call: () => readonly [ApiFn<P, R>, P] | null,
): Signal<R | undefined> {
  const preload = inject(Preload);
  return computed(() => {
    const c = call();
    return c ? preload.peek(...c) : undefined;
  });
}

function held<R>(call: Promise<R>): Promise<R | undefined> {
  return Promise.race([call.catch(() => undefined), wait(HOLD_MS).then(() => undefined)]);
}

/** Key order and absent vs `undefined` don't matter, like on the wire. */
function keyOf(fn: { PATH: string }, params: unknown): string {
  const flat =
    params && typeof params === 'object'
      ? Object.entries(params)
          .filter(([, v]) => v !== undefined && v !== null)
          .sort(([a], [b]) => a.localeCompare(b))
      : params;
  return `${fn.PATH} ${JSON.stringify(flat)}`;
}

function wait(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}
