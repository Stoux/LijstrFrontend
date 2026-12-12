import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Avatar } from '../../shared/ui/avatar';
import { NightSession } from '../data/night-session';
import { initialsOf } from '../../shared/ui/avatar';

/** Who's here; the host starts once someone else is in. Late joiners can still come in after. */
@Component({
  selector: 'app-night-lobby',
  imports: [TranslocoDirective, HlmButtonImports, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'movienight.lobby'" class="grid gap-8 lg:grid-cols-2">
      <section>
        <p class="text-muted-foreground text-sm">{{ t('share') }}</p>
      </section>
      <section class="card p-4" data-testid="night-lobby">
        <div class="flex items-center justify-between">
          <h2 class="font-semibold">{{ t('title') }}</h2>
          <span class="text-muted-foreground text-xs">{{ session.members().length }}</span>
        </div>
        <ul class="mt-3 space-y-2">
          @for (m of session.members(); track m.id) {
            <li class="flex items-center gap-3" data-testid="night-member">
              <app-avatar
                [class.opacity-40]="!m.online"
                [initials]="initials(m.name)"
                [seed]="m.userId ?? m.id + 1000"
                [size]="32"
              />
              <span class="min-w-0 flex-1 truncate" [class.text-muted-foreground]="!m.online">
                {{ m.id === session.me() ? t('you') : m.name }}
              </span>
              @if (m.host) {
                <span class="chip text-[10px]!">{{ t('host') }}</span>
              } @else if (m.userId === null || m.userId === undefined) {
                <span class="chip text-[10px]!">{{ t('guest') }}</span>
              }
              <span class="text-xs" [class]="m.online ? 'text-good' : 'text-faint'">
                {{ m.online ? t('online') : t('away') }}
              </span>
            </li>
          }
        </ul>
        @if (session.isHost()) {
          <button
            hlmBtn
            class="mt-5 w-full"
            type="button"
            [disabled]="others() < 1 || busy()"
            (click)="start()"
            data-testid="night-start"
          >
            {{ others() < 1 ? t('waitStart') : t('start', { n: session.members().length }) }}
          </button>
        } @else {
          <p class="text-muted-foreground mt-5 text-center text-sm">{{ t('waitHost') }}</p>
        }
        <p class="text-faint mt-2 text-center text-[11px]">{{ t('late') }}</p>
        <button
          type="button"
          class="text-muted-foreground mt-3 w-full text-center text-xs underline"
          (click)="leave()"
        >
          {{ t('leave') }}
        </button>
      </section>
    </div>
  `,
})
export class NightLobby {
  protected readonly session = inject(NightSession);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly others = computed(
    () => this.session.members().filter((m) => m.id !== this.session.me()).length,
  );

  protected initials(name: string): string {
    return initialsOf(name);
  }

  protected async start(): Promise<void> {
    this.busy.set(true);
    try {
      await this.session.toQuestions();
    } finally {
      this.busy.set(false);
    }
  }

  protected async leave(): Promise<void> {
    await this.session.leave();
    await this.router.navigateByUrl('/');
  }
}
