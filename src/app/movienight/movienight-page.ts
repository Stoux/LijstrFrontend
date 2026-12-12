import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { createMovieNight } from '../core/api/fn/movie-night/create-movie-night';
import { CurrentGroup } from '../core/auth/current-group';
import { normalizeCode } from './data/night-calc';

/** `/filmavond`: start a night (you host it), or join one with a code. */
@Component({
  selector: 'app-movienight-page',
  imports: [TranslocoDirective, RouterLink, HlmButtonImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'movienight'" class="max-w-xl px-4 py-6 lg:px-8">
      <h1 class="h-display text-4xl">{{ t('title') }} 🍿</h1>
      <p class="text-muted-foreground mt-1 text-sm">{{ t('start.intro') }}</p>

      <button
        hlmBtn
        class="mt-6 w-full sm:w-auto"
        type="button"
        [disabled]="busy()"
        (click)="create()"
      >
        {{ t('start.new') }}
      </button>

      <form class="card mt-6 p-4" (submit)="$event.preventDefault(); joinCode()">
        <label class="label" for="night-code">{{ t('start.codeLabel') }}</label>
        <div class="mt-2 flex gap-2">
          <input
            id="night-code"
            class="input font-mono uppercase"
            autocomplete="off"
            [placeholder]="t('start.codePlaceholder')"
            [value]="code()"
            (input)="code.set($any($event.target).value)"
          />
          <button hlmBtn variant="secondary" type="submit" [disabled]="!code().trim()">
            {{ t('start.join') }}
          </button>
        </div>
      </form>

      <a class="card mt-4 block p-4 hover:bg-surface-2" routerLink="/samen-kijken">
        <div class="font-semibold">{{ t('start.together') }}</div>
        <div class="text-muted-foreground text-sm">{{ t('start.togetherText') }}</div>
      </a>
    </div>
  `,
})
export class MovienightPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly group = inject(CurrentGroup);

  protected readonly code = signal('');
  protected readonly busy = signal(false);

  protected async create(): Promise<void> {
    this.busy.set(true);
    try {
      const night = await this.api.invoke(createMovieNight, {
        body: { groupId: this.group.group()?.id ?? null },
      });
      await this.router.navigate(['/filmavond', night.code]);
    } finally {
      this.busy.set(false);
    }
  }

  protected joinCode(): void {
    const code = normalizeCode(this.code());
    if (code) void this.router.navigate(['/filmavond', code]);
  }
}
