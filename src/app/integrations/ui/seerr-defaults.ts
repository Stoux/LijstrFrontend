import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  resource,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import { listSeerrTargets } from '../../core/api/fn/integrations/list-seerr-targets';
import type { SeerrDefaults, SeerrTarget } from '../../core/api/models';

/**
 * Seerr's request defaults for films or series: which Radarr / Sonarr server, quality profile and
 * folder. Starts on the target Seerr marks as default.
 */
@Component({
  selector: 'app-seerr-defaults',
  imports: [TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <fieldset *transloco="let t; prefix: 'integrations.seerr'" class="space-y-3">
      <legend class="label mb-2">{{ t(show() ? 'shows' : 'movies') }}</legend>
      @if (targets().length) {
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="block">
            <span class="label">{{ t('server') }}</span>
            <select
              #server
              class="input mt-1"
              (change)="setServer(+server.value)"
              [attr.data-testid]="'seerr-server-' + (show() ? 'show' : 'movie')"
            >
              @for (s of targets(); track s.serverId) {
                <option [value]="s.serverId" [selected]="s.serverId === target()?.serverId">
                  {{ s.name }}{{ s.is4k ? ' (4K)' : '' }}
                </option>
              }
            </select>
          </label>
          <label class="block">
            <span class="label">{{ t('quality') }}</span>
            <select
              #profile
              class="input mt-1"
              (change)="value.set({ ...current(), profileId: +profile.value })"
            >
              @for (p of target()?.profiles ?? []; track p.id) {
                <option [value]="p.id" [selected]="p.id === current().profileId">
                  {{ p.name }}
                </option>
              }
            </select>
          </label>
        </div>
      } @else if (!loaded.isLoading()) {
        <p class="text-muted-foreground text-sm">{{ t('noTargets') }}</p>
      }
    </fieldset>
  `,
})
export class SeerrDefaultsPicker {
  readonly connectionId = input.required<number>();
  readonly show = input(false);
  readonly value = model<SeerrDefaults | null>(null);

  private readonly api = inject(Api);
  protected readonly loaded = resource({
    params: () => ({ id: this.connectionId(), show: this.show() }),
    loader: ({ params }) => this.api.invoke(listSeerrTargets, params),
  });
  protected readonly targets = computed<SeerrTarget[]>(() =>
    this.loaded.hasValue() ? (this.loaded.value() ?? []) : [],
  );
  /** Your choice, else Seerr's default target with its first profile. */
  protected readonly current = computed<SeerrDefaults>(() => {
    const v = this.value();
    if (v) return v;
    const t = this.targets().find((x) => x.isDefault) ?? this.targets()[0];
    return t ? defaultsOf(t) : { is4k: false };
  });
  protected readonly target = computed(() =>
    this.targets().find((t) => t.serverId === this.current().serverId),
  );

  protected setServer(serverId: number): void {
    const t = this.targets().find((x) => x.serverId === serverId);
    if (t) this.value.set(defaultsOf(t));
  }

  /** What to save: your choice or the default shown. */
  resolved(): SeerrDefaults | null {
    return this.targets().length ? this.current() : null;
  }
}

function defaultsOf(t: SeerrTarget): SeerrDefaults {
  return {
    serverId: t.serverId,
    is4k: t.is4k,
    profileId: t.profiles[0]?.id ?? null,
    rootFolder: t.rootFolders[0] ?? null,
  };
}
