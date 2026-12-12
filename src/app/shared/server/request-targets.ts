import { Injectable, computed, inject, resource } from '@angular/core';
import { Api } from '../../core/api/api';
import { listRequestTargets } from '../../core/api/fn/integrations/list-request-targets';
import type { RequestTarget } from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { apiContext } from '../../core/http/api-context';

/** The Seerr connections you may request through, loaded once per session. */
@Injectable({ providedIn: 'root' })
export class RequestTargets {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly loaded = resource({
    params: () => this.auth.me()?.id,
    loader: () => this.api.invoke(listRequestTargets, {}, apiContext({ quiet: true })),
  });
  readonly list = computed<RequestTarget[]>(() =>
    this.loaded.hasValue() ? (this.loaded.value() ?? []) : [],
  );
}
