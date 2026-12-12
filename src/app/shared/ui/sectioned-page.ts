import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowLeft, lucideChevronRight } from '@ng-icons/lucide';

export interface PageSection {
  slug: string;
  /** translated */
  label: string;
  /** translated, shown on the mobile index */
  description: string;
  icon: string;
}

/**
 * Settings / admin layout from the prototype. Mobile: the section list first, a section opens as
 * its own screen (`<base>/<slug>`). Desktop: side nav + the section, the first one by default.
 * The caller registers the icons and projects the current section's content.
 */
@Component({
  selector: 'app-sectioned-page',
  imports: [RouterLink, NgIcon],
  providers: [provideIcons({ lucideArrowLeft, lucideChevronRight })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-5xl px-4 py-6 lg:px-8">
      @if (!slug()) {
        <div class="lg:hidden" data-testid="section-index">
          @if (kicker()) {
            <div class="label">{{ kicker() }}</div>
          }
          <h1 class="h-display text-4xl">{{ title() }}</h1>
          <div class="card mt-4 divide-y">
            @for (s of sections(); track s.slug) {
              <a [routerLink]="[base(), s.slug]" class="flex w-full items-center gap-3 px-4 py-3.5">
                <ng-icon [name]="s.icon" size="16" class="text-muted-foreground" />
                <span class="min-w-0 flex-1">
                  <span class="block text-sm font-semibold">{{ s.label }}</span>
                  <span class="text-muted-foreground block text-xs">{{ s.description }}</span>
                </span>
                <ng-icon name="lucideChevronRight" size="14" class="text-muted-foreground" />
              </a>
            }
          </div>
        </div>
      }

      <div [class.hidden]="!slug()" class="lg:block">
        <a
          [routerLink]="base()"
          class="text-muted-foreground mb-3 flex items-center gap-1 text-sm lg:hidden"
        >
          <ng-icon name="lucideArrowLeft" size="14" />{{ title() }}
        </a>
        @if (kicker()) {
          <div class="label hidden lg:block">{{ kicker() }}</div>
        }
        <h1 class="h-display hidden text-4xl lg:block lg:text-5xl">{{ title() }}</h1>
        <h1 class="h-display text-3xl lg:hidden">{{ current().label }}</h1>
        <div class="mt-5 grid gap-6 lg:grid-cols-[210px_1fr]">
          <nav
            class="sticky hidden flex-col gap-1 self-start lg:flex"
            style="top: calc(var(--stk) + 1.5rem)"
          >
            @for (s of sections(); track s.slug) {
              <a
                [routerLink]="[base(), s.slug]"
                class="flex items-center gap-2 rounded-ui px-3 py-2 text-left text-sm"
                [class]="
                  s.slug === current().slug
                    ? 'bg-secondary font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                "
                [attr.aria-current]="s.slug === current().slug ? 'page' : null"
              >
                <ng-icon [name]="s.icon" size="14" />{{ s.label }}
              </a>
            }
          </nav>
          <div class="min-w-0"><ng-content /></div>
        </div>
      </div>
    </section>
  `,
})
export class SectionedPage {
  readonly title = input.required<string>();
  readonly kicker = input<string>();
  readonly base = input.required<string>();
  readonly sections = input.required<PageSection[]>();
  /** route param; empty = index (mobile) / first section (desktop) */
  readonly slug = input<string>();

  readonly current = computed(
    () => this.sections().find((s) => s.slug === this.slug()) ?? this.sections()[0],
  );
}
