import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Auth } from '../../core/auth/auth';
import { Notifier } from '../../core/notify/notifier';
import { TranslocoService } from '@jsverse/transloco';
import { NightSession } from '../data/night-session';
import { NightLobby } from './night-lobby';
import { NightQuestions } from './night-questions';
import { NightResult } from './night-result';
import { NightSwipe } from './night-swipe';

const STEPS = ['lobby', 'questions', 'swiping', 'done'] as const;

/**
 * `/filmavond/:code`: one live night. Logged in you join on opening the link; without an account
 * you join as a guest with a name. Then the night's status decides the step, for everyone at once.
 */
@Component({
  selector: 'app-night-page',
  imports: [
    TranslocoDirective,
    RouterLink,
    HlmButtonImports,
    NightLobby,
    NightQuestions,
    NightSwipe,
    NightResult,
  ],
  providers: [NightSession],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'movienight'" class="max-w-5xl px-4 py-6 lg:px-8">
      <div class="flex items-center gap-3">
        <!-- min-w-0 + wrap: a wider fallback font can't push the page wider than the screen -->
        <h1 class="h-display min-w-0 flex-1 text-3xl break-words lg:text-4xl">
          {{ t('title') }} 🍿
        </h1>
        @if (session.night(); as n) {
          <button
            type="button"
            class="chip num shrink-0"
            [attr.aria-label]="t('copyLink')"
            (click)="share()"
            data-testid="night-code"
          >
            {{ t('code', { code: n.code }) }}
          </button>
        }
      </div>
      @if (session.status(); as status) {
        <div class="mt-3 flex gap-1.5" aria-hidden="true">
          @for (s of steps; track s; let i = $index) {
            <div
              class="h-1 flex-1 rounded-full"
              [class]="stepIndex() >= i ? 'bg-primary' : 'bg-surface-2'"
            ></div>
          }
        </div>
      }

      @if (notFound()) {
        <p class="text-muted-foreground mt-8" data-testid="night-not-found">{{ t('notFound') }}</p>
      } @else if (!session.night() && !needsJoin()) {
        <div class="skeleton mt-8 h-64" aria-busy="true"></div>
      } @else if (session.me() === null) {
        <!-- not in it yet -->
        <section class="card mx-auto mt-8 max-w-md p-5" data-testid="night-join">
          <h2 class="font-semibold">{{ t('join.title') }}</h2>
          @if (session.status() === 'done') {
            <p class="text-muted-foreground mt-1 text-sm">{{ t('join.over') }}</p>
          } @else if (auth.loggedIn()) {
            <p class="text-muted-foreground mt-1 text-sm">
              {{ t('join.member', { name: auth.me()?.displayName }) }}
            </p>
            <button hlmBtn class="mt-4 w-full" type="button" [disabled]="busy()" (click)="join()">
              {{ t('join.button') }}
            </button>
          } @else {
            <p class="text-muted-foreground mt-1 text-sm">{{ t('join.guestText') }}</p>
            <form class="mt-4" (submit)="$event.preventDefault(); joinAsGuest()">
              <label class="label" for="guest-name">{{ t('join.nameLabel') }}</label>
              <input
                id="guest-name"
                class="input mt-1"
                maxlength="30"
                autocomplete="nickname"
                [value]="name()"
                (input)="name.set($any($event.target).value)"
              />
              <button
                hlmBtn
                class="mt-3 w-full"
                type="submit"
                [disabled]="busy() || !name().trim()"
              >
                {{ t('join.guestButton') }}
              </button>
            </form>
            <a
              class="link mt-4 block text-center text-sm"
              routerLink="/login"
              [queryParams]="{ terug: here() }"
              >{{ t('join.login') }}</a
            >
          }
        </section>
      } @else {
        @switch (session.status()) {
          @case ('lobby') {
            <app-night-lobby class="mt-6" />
          }
          @case ('questions') {
            <app-night-questions class="mt-6" />
          }
          @case ('swiping') {
            <app-night-swipe class="mt-5" />
          }
          @case ('done') {
            <app-night-result class="mt-6" />
          }
        }
      }
    </div>
  `,
})
export class NightPage {
  readonly code = input.required<string>();

  protected readonly session = inject(NightSession);
  protected readonly auth = inject(Auth);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);

  protected readonly steps = STEPS;
  protected readonly notFound = signal(false);
  /** Not in the night yet and not logged in: the guest form, before we know the night. */
  protected readonly needsJoin = signal(false);
  protected readonly busy = signal(false);
  protected readonly name = signal('');
  protected readonly stepIndex = computed(() => STEPS.indexOf(this.session.status() ?? 'lobby'));

  constructor() {
    effect(() => {
      const code = this.code();
      untracked(() => void this.load(code));
    });
  }

  protected here(): string {
    return `/filmavond/${this.code()}`;
  }

  protected async join(): Promise<void> {
    await this.run(() => this.session.join());
  }

  protected async joinAsGuest(): Promise<void> {
    await this.run(() => this.session.joinAsGuest(this.name().trim()));
  }

  protected async share(): Promise<void> {
    const url = `${location.origin}${this.here()}`;
    if (navigator.share) {
      await navigator.share({ url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    this.notifier.success(this.transloco.translate('movienight.copied'));
  }

  private async load(code: string): Promise<void> {
    this.notFound.set(false);
    this.needsJoin.set(false);
    try {
      // null: the API only shows a night to its members, so not in it (or no such code) yet
      const night = await this.session.open(code);
      if (night && night.me !== null && night.me !== undefined) return;
      if (!this.auth.loggedIn()) {
        // a guest names themselves first; a wrong code shows up when they try
        this.needsJoin.set(true);
        return;
      }
      // opening the link is the intent: logged-in people join right away
      if (!night || night.status !== 'done') await this.session.join();
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 404) {
        this.notFound.set(true);
        return;
      }
      throw error;
    }
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await action();
    } catch (error) {
      // joining a code that doesn't exist (or a night that's gone)
      if (!(error instanceof HttpErrorResponse && error.status === 404)) throw error;
      this.notFound.set(true);
    } finally {
      this.busy.set(false);
    }
  }
}
