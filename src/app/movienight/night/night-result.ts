import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Auth } from '../../core/auth/auth';
import { Avatar, initialsOf } from '../../shared/ui/avatar';
import { TMDB } from '../../shared/ui/tmdb';
import { ranked } from '../data/night-calc';
import { NightSession } from '../data/night-session';

/** The pick (if any), "samen gezien loggen" for account members, and the full tally. */
@Component({
  selector: 'app-night-result',
  imports: [TranslocoDirective, RouterLink, HlmButtonImports, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      *transloco="let t; prefix: 'movienight.done'"
      class="mx-auto max-w-2xl"
      data-testid="night-result"
    >
      @if (chosen(); as c) {
        <div class="card flex items-center gap-4 p-5" data-testid="night-chosen">
          @if (c.poster) {
            <img class="w-20 rounded-ui" [src]="tmdb + 'w154' + c.poster" alt="" />
          }
          <div class="min-w-0 flex-1">
            <div class="label">{{ t('tonight') }}</div>
            <div class="font-display text-3xl leading-tight">{{ c.title }}</div>
            <div class="text-muted-foreground mt-1 text-xs">
              {{ t('with', { names: withNames() }) }}
            </div>
            @if (isGuest()) {
              <p class="text-faint mt-2 text-[11px]">{{ t('guestText') }}</p>
            } @else if (session.night()?.logged) {
              <p class="text-good mt-3 text-sm" data-testid="night-logged">{{ t('logged') }}</p>
            } @else {
              <button
                hlmBtn
                size="sm"
                class="mt-3"
                type="button"
                [disabled]="busy()"
                (click)="log()"
              >
                {{ t('log') }}
              </button>
              <p class="text-faint mt-2 text-[11px]">
                {{ t('logText', { name: firstName() }) }}
              </p>
            }
          </div>
        </div>
      } @else {
        <p class="text-muted-foreground">{{ t('noPick') }}</p>
      }

      @if (tally().length) {
        <h2 class="mt-6 font-semibold">{{ chosen() ? t('others') : t('results') }}</h2>
        <ol class="mt-2 divide-y">
          @for (r of tally(); track r.titleId; let i = $index) {
            <li class="flex items-center gap-3 py-2.5">
              <span class="h-display text-faint num w-6 text-2xl">{{ i + 1 }}</span>
              <div class="min-w-0 flex-1">
                <div class="truncate font-semibold">{{ session.card(r.titleId)?.title }}</div>
                <div class="mt-0.5 flex gap-1">
                  @for (m of session.members(); track m.id) {
                    <app-avatar
                      [class]="r.yes.includes(m.id) ? '' : 'opacity-25 grayscale'"
                      [initials]="initials(m.name)"
                      [seed]="m.userId ?? m.id + 1000"
                      [size]="16"
                      [name]="m.name"
                    />
                  }
                </div>
              </div>
              <span
                class="text-xs"
                [class]="
                  r.yes.length === session.members().length
                    ? 'text-good font-semibold'
                    : 'text-muted-foreground'
                "
                >{{ t('yesOf', { yes: r.yes.length, n: session.members().length }) }}</span
              >
            </li>
          }
        </ol>
      }
      <a hlmBtn variant="secondary" size="sm" class="mt-4 w-full" routerLink="/filmavond">{{
        t('again')
      }}</a>
    </div>
  `,
})
export class NightResult {
  protected readonly session = inject(NightSession);
  private readonly auth = inject(Auth);
  protected readonly tmdb = TMDB;
  protected readonly busy = signal(false);

  protected readonly chosen = computed(() => {
    const id = this.session.night()?.chosenTitleId;
    return id === null || id === undefined ? null : this.session.card(id);
  });
  protected readonly tally = computed(() =>
    ranked(this.session.night()?.votes ?? []).filter(
      (r) => r.titleId !== this.session.night()?.chosenTitleId,
    ),
  );
  protected readonly isGuest = computed(() => !this.session.self()?.userId);
  protected readonly withNames = computed(() =>
    this.session
      .members()
      .filter((m) => m.id !== this.session.me())
      .map((m) => m.name.split(' ')[0])
      .join(', '),
  );
  protected readonly firstName = computed(() => this.auth.me()?.displayName.split(' ')[0] ?? '');

  protected initials(name: string): string {
    return initialsOf(name);
  }

  protected async log(): Promise<void> {
    this.busy.set(true);
    try {
      await this.session.log();
    } finally {
      this.busy.set(false);
    }
  }
}
