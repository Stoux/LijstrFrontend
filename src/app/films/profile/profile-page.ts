import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideSettings } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Auth } from '../../core/auth/auth';
import { CurrentGroup } from '../../core/auth/current-group';
import { Avatar } from '../../shared/ui/avatar';
import { FilmStore } from '../data/film-store';
import { ProfileFilms } from './profile-films';

/**
 * A profile, films and series: `/account` is yours, `/profiel/:username` anyone's you may see.
 * The name comes from your session, else the views' user block (the group's members until then).
 */
@Component({
  selector: 'app-profile-page',
  imports: [RouterLink, NgIcon, TranslocoDirective, HlmButtonImports, Avatar, ProfileFilms],
  providers: [provideIcons({ lucideSettings })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'films.profile'" class="max-w-5xl px-4 pt-6 pb-12 lg:px-8">
      @if (who(); as w) {
        <header class="flex items-center gap-4">
          @if (w.initials) {
            <app-avatar [initials]="w.initials" [seed]="w.id" [color]="w.color" [size]="64" />
          }
          <div class="min-w-0 flex-1">
            <h1 class="h-display text-4xl">{{ w.displayName }}</h1>
            <div class="text-muted-foreground text-sm">
              &#64;{{ w.username }}
              @if (films.user()?.profilePublic === false) {
                · <span data-testid="profile-private">{{ t('private') }}</span>
              }
            </div>
          </div>
          @if (self()) {
            <a
              hlmBtn
              size="sm"
              variant="secondary"
              routerLink="/instellingen"
              [attr.aria-label]="t('settings')"
              [attr.title]="t('settings')"
            >
              <ng-icon name="lucideSettings" size="14" />
            </a>
          }
        </header>
        <app-profile-films #films class="mt-4" [username]="w.username" [self]="self()" />
      }
    </div>
  `,
})
export class ProfilePage {
  /** Absent on `/account`: then it's you. */
  readonly username = input<string>();

  private readonly auth = inject(Auth);
  private readonly store = inject(FilmStore);
  private readonly group = inject(CurrentGroup);
  private readonly filmsView = viewChild(ProfileFilms);

  protected readonly self = computed(() => {
    const name = this.username();
    return !name || name === this.auth.me()?.username;
  });
  protected readonly who = computed(() => {
    const me = this.auth.me();
    if (this.self()) {
      return me
        ? { id: me.id, username: me.username, displayName: me.displayName, initials: me.initials }
        : null;
    }
    const username = this.username() as string;
    // the view's user block once it's in; the group's members until then
    const fromView = this.filmsView()?.user()?.user;
    const member = this.store.members().find((m) => m.username === username);
    return fromView ?? member ?? { id: 0, username, displayName: username, initials: '' };
  });

  constructor() {
    effect(() => {
      const slug = this.group.slug();
      if (slug && !this.self()) {
        untracked(() => void this.store.open(slug).catch(() => undefined));
      }
    });
  }
}
