import { computed, type Resource, type Signal } from '@angular/core';

/** `resource.value()` throws while the resource is in an error state; this doesn't. */
export function valueOr<T, F>(resource: Resource<T | undefined>, fallback: F): T | F {
  return resource.hasValue() ? (resource.value() as T) : fallback;
}

/**
 * The resource's value, else what the route preloaded for this page (core/preload.ts), so the
 * first render already has the data instead of a loading state.
 */
export function orPreloaded<T>(
  resource: Resource<T | undefined>,
  preloaded: Signal<T | undefined>,
): Signal<T | null> {
  return computed(() => valueOr(resource, null) ?? preloaded() ?? null);
}
