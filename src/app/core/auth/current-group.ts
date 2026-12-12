import { Injectable, computed, inject } from '@angular/core';
import { Auth } from './auth';

/** The group the screens show. Launch UI = one group (no switcher): your first. */
@Injectable({ providedIn: 'root' })
export class CurrentGroup {
  private readonly auth = inject(Auth);

  readonly group = computed(() => this.auth.me()?.groups[0] ?? null);
  readonly slug = computed(() => this.group()?.slug ?? null);
}
