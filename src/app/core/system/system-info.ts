import { Injectable, inject, resource } from '@angular/core';
import { Api } from '../api/api';
import { ping } from '../api/fn/system/ping';

/** Backend version from the ping endpoint, fetched once per app load. */
@Injectable({ providedIn: 'root' })
export class SystemInfo {
  private readonly api = inject(Api);

  readonly ping = resource({ loader: () => this.api.invoke(ping) });
  readonly webVersion = LIJSTR_WEB_VERSION;
}
