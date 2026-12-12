import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Wordmark } from '../shared/ui/wordmark';

/** Pages visitors can see without an account (public group, about): a thin bar, no app nav. */
@Component({
  selector: 'app-public-layout',
  imports: [RouterOutlet, RouterLink, TranslocoPipe, HlmButtonImports, Wordmark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header
      class="bg-background/90 sticky top-0 z-40 border-b backdrop-blur-md"
      data-testid="public-bar"
    >
      <div class="flex h-14 items-center gap-3 px-4 lg:px-8">
        <a routerLink="/" class="text-xl"><app-wordmark /></a>
        <span class="text-muted-foreground hidden text-xs sm:inline">{{
          'public.visitor' | transloco
        }}</span>
        <a hlmBtn size="sm" class="ml-auto" routerLink="/login">{{ 'nav.login' | transloco }}</a>
      </div>
    </header>
    <main><router-outlet /></main>
  `,
})
export class PublicLayout {}
