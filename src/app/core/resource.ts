import type { Resource } from '@angular/core';

/** `resource.value()` throws while the resource is in an error state; this doesn't. */
export function valueOr<T, F>(resource: Resource<T | undefined>, fallback: F): T | F {
  return resource.hasValue() ? (resource.value() as T) : fallback;
}
