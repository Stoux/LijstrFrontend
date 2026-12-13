import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
  resource,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBell, lucideMenu, lucideSearch } from '@ng-icons/lucide';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter } from 'rxjs';
import { Api } from '../core/api/api';
import { getLists } from '../core/api/fn/lists/get-lists';
import { Auth } from '../core/auth/auth';
import { CurrentGroup } from '../core/auth/current-group';
import { apiContext } from '../core/http/api-context';
import { valueOr } from '../core/resource';
import { LiveStream } from '../core/live/live-stream';
import { Online } from '../core/system/online';
import { Feedback } from '../shared/feedback/feedback';
import { FeedbackDialog } from '../shared/feedback/feedback-dialog';
import { Wordmark } from '../shared/ui/wordmark';
import { bottomTabs, navIcons, sidebarNav } from './nav';

/** Lists under "Lijsten" in the sidebar. */
const SIDEBAR_LISTS = 4;
import { UserMenu } from './user-menu';

/** App shell from the prototype: sidebar on desktop, sticky header + bottom tabs on mobile. */
@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NgIcon,
    TranslocoPipe,
    Wordmark,
    UserMenu,
    FeedbackDialog,
  ],
  providers: [provideIcons({ ...navIcons, lucideBell, lucideMenu, lucideSearch })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-dvh">
      <aside
        class="bg-background sticky top-0 hidden h-dvh shrink-0 flex-col gap-1 border-r p-3 transition-all lg:flex"
        [class]="collapsed() ? 'w-[68px]' : 'w-60'"
        data-testid="sidebar"
      >
        <div
          class="flex items-center px-2 py-3"
          [class]="collapsed() ? 'justify-center' : 'justify-between'"
        >
          @if (!collapsed()) {
            <a routerLink="/" class="text-2xl"><app-wordmark /></a>
          }
          <button
            type="button"
            class="text-muted-foreground hover:text-foreground"
            [attr.aria-label]="'shell.collapse' | transloco"
            [attr.aria-expanded]="!collapsed()"
            (click)="collapsed.set(!collapsed())"
          >
            <ng-icon name="lucideMenu" size="18" />
          </button>
        </div>

        <a
          routerLink="/zoeken"
          class="text-muted-foreground hover:text-foreground mb-2 flex items-center gap-3 rounded-ui border px-3 py-2 text-sm"
          [class.justify-center]="collapsed()"
        >
          <ng-icon name="lucideSearch" size="18" />
          @if (!collapsed()) {
            <span>{{ 'nav.search' | transloco }}</span>
          }
        </a>

        <nav class="flex flex-col gap-1" [attr.aria-label]="'shell.mainNav' | transloco">
          @for (item of sidebarNav; track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive
              #rla="routerLinkActive"
              [routerLinkActiveOptions]="{ exact: !!item.exact }"
              class="flex items-center gap-3 rounded-ui px-3 py-2 text-sm font-medium"
              [class.justify-center]="collapsed()"
              [class.bg-secondary]="rla.isActive"
              [class.text-foreground]="rla.isActive"
              [class.text-muted-foreground]="!rla.isActive"
              [class.hover:text-foreground]="!rla.isActive"
              [attr.title]="collapsed() ? (item.label | transloco) : null"
            >
              <span class="relative grid">
                <ng-icon [name]="item.icon" size="18" />
                @if (collapsed() && item.path === '/inbox' && live.inboxCount()) {
                  <span class="bg-primary absolute -top-1 -right-1 size-2 rounded-full"></span>
                }
              </span>
              @if (!collapsed()) {
                <span class="flex-1">{{ item.label | transloco }}</span>
                @if (item.path === '/inbox' && live.inboxCount(); as n) {
                  <span
                    class="bg-primary text-primary-foreground num rounded-full px-1.5 text-[11px] font-bold"
                    data-testid="inbox-badge"
                    >{{ n }}</span
                  >
                }
              }
            </a>
          }
        </nav>

        @if (!collapsed() && auth.me()) {
          <div class="min-h-0 overflow-y-auto">
            @if (groups().length > 1) {
              <div class="label mt-5 px-3">{{ 'shell.groups' | transloco }}</div>
              <div class="flex flex-col" data-testid="sidebar-groups">
                @for (g of groups(); track g.id) {
                  <a
                    [routerLink]="['/groep', g.slug]"
                    class="text-muted-foreground hover:text-foreground flex items-center gap-2 px-3 py-1.5 text-sm"
                  >
                    <span class="bg-primary size-2 shrink-0 rounded-full"></span>
                    <span class="truncate">{{ g.name }}</span>
                  </a>
                }
              </div>
            }
            <div class="label mt-4 px-3">{{ 'shell.lists' | transloco }}</div>
            <div class="flex flex-col" data-testid="sidebar-lists">
              @for (l of recentLists(); track l.id) {
                <a
                  [routerLink]="['/lijsten', l.id]"
                  class="text-muted-foreground hover:text-foreground truncate px-3 py-1.5 text-sm"
                  >{{ l.name }}</a
                >
              }
              <a
                routerLink="/samen-kijken"
                class="text-muted-foreground hover:text-foreground truncate px-3 py-1.5 text-sm"
                >🍿 {{ 'shell.together' | transloco }}</a
              >
            </div>
          </div>
        }

        <div class="mt-auto flex items-center gap-2 border-t px-2 pt-3">
          <app-user-menu side="top" />
          @if (!collapsed() && auth.me(); as me) {
            <span class="flex-1 truncate text-sm font-medium">{{ me.displayName }}</span>
            <a
              routerLink="/inbox"
              class="text-muted-foreground hover:bg-secondary grid size-9 place-items-center rounded-ui"
              [attr.aria-label]="'nav.inbox' | transloco"
            >
              <ng-icon name="lucideBell" size="20" />
            </a>
          }
        </div>
      </aside>

      <div class="flex min-w-0 flex-1 flex-col">
        <header
          class="bg-background/90 sticky top-0 z-40 flex h-14 items-center gap-2 border-b px-4 backdrop-blur-md lg:hidden"
        >
          <a routerLink="/" class="mr-auto text-xl"><app-wordmark /></a>
          <a
            routerLink="/zoeken"
            class="text-muted-foreground grid size-9 place-items-center"
            [attr.aria-label]="'nav.search' | transloco"
          >
            <ng-icon name="lucideSearch" size="20" />
          </a>
          <app-user-menu />
        </header>

        @if (!online.online()) {
          <div
            class="bg-secondary text-muted-foreground border-b px-4 py-2 text-center text-xs"
            role="status"
            data-testid="offline-banner"
          >
            {{ 'system.offline' | transloco }}
          </div>
        }

        <main class="min-w-0 flex-1 pb-24 lg:pb-10">
          <router-outlet />
        </main>
      </div>

      @if (feedback.openFor() !== null) {
        <app-feedback-dialog />
      }

      <nav
        class="bg-background/90 fixed inset-x-0 bottom-0 z-40 flex border-t pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
        [attr.aria-label]="'shell.mainNav' | transloco"
        data-testid="bottom-tabs"
      >
        @for (tab of bottomTabs; track tab.path) {
          <a
            [routerLink]="tab.path"
            routerLinkActive
            #rla="routerLinkActive"
            [routerLinkActiveOptions]="{ exact: !!tab.exact }"
            class="flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-semibold"
            [class.text-primary]="rla.isActive"
            [class.text-muted-foreground]="!rla.isActive"
          >
            <span class="relative grid">
              <ng-icon [name]="tab.icon" size="22" />
              @if (tab.path === '/inbox' && live.inboxCount(); as n) {
                <span
                  class="bg-primary text-primary-foreground num absolute -top-1.5 -right-2.5 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-bold"
                  data-testid="inbox-badge"
                  >{{ n > 99 ? '99+' : n }}</span
                >
              }
            </span>
            <span>{{ tab.label | transloco }}</span>
          </a>
        }
      </nav>
    </div>
  `,
})
export class Shell {
  protected readonly auth = inject(Auth);
  protected readonly online = inject(Online);
  protected readonly feedback = inject(Feedback);
  /** Opens the tab's `/me/stream` for the inbox badge. */
  protected readonly live = inject(LiveStream);
  protected readonly collapsed = signal(false);
  protected readonly sidebarNav = sidebarNav;
  protected readonly bottomTabs = bottomTabs;
  protected readonly groups = computed(() => this.auth.me()?.groups ?? []);

  private readonly api = inject(Api);
  /** Bumped on every visit to a Lijsten page: lists made or renamed there show up. */
  private readonly listsSeen = signal(0);
  private readonly lists = resource({
    params: () => (this.auth.loggedIn() ? this.listsSeen() : undefined),
    loader: () => this.api.invoke(getLists, {}, apiContext({ quiet: true })),
  });
  /** The sidebar's shortcuts: your and your groups' lists, most recently changed first. */
  protected readonly recentLists = computed(() => {
    const data = valueOr(this.lists, null);
    return data
      ? [...data.mine, ...data.groups]
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .slice(0, SIDEBAR_LISTS)
      : [];
  });

  constructor() {
    const injector = inject(Injector);
    const group = inject(CurrentGroup);
    inject(Router)
      .events.pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        filter((e) => e.urlAfterRedirects.startsWith('/lijsten')),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.listsSeen.update((n) => n + 1));
    // warm the films list in the background once the first page is up, so it opens from memory
    afterNextRender(() => {
      const slug = group.slug();
      const save = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
        ?.saveData;
      if (!slug || save || !this.auth.can('movies')) {
        return;
      }
      const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 1500));
      idle(() => {
        void import('../films/data/film-store').then((m) =>
          injector.get(m.FilmStore).prefetch(slug),
        );
      });
    });
  }
}
