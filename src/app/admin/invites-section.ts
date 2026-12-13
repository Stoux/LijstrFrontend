import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  resource,
  signal,
} from '@angular/core';
import { FormField, FormRoot, email, form } from '@angular/forms/signals';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCopy } from '@ng-icons/lucide';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { adminCreateInvite } from '../core/api/fn/admin/admin-create-invite';
import { adminListGroups } from '../core/api/fn/admin/admin-list-groups';
import { adminListInvites } from '../core/api/fn/admin/admin-list-invites';
import { adminResendInvite } from '../core/api/fn/admin/admin-resend-invite';
import { adminRevokeInvite } from '../core/api/fn/admin/admin-revoke-invite';
import type { Invite } from '../core/api/models';
import { submitErrors } from '../core/http/problem';
import { Preload, preloadedFor } from '../core/preload';
import { valueOr } from '../core/resource';
import { Notifier } from '../core/notify/notifier';
import { ConfirmButton } from '../shared/ui/confirm-button';
import { FieldErrors, FormError } from '../shared/ui/form-errors';

const DAY = 24 * 60 * 60 * 1000;

export function daysLeft(expiresAt: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / DAY));
}

@Component({
  selector: 'app-invites-section',
  imports: [
    FormRoot,
    FormField,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    FieldErrors,
    FormError,
    ConfirmButton,
  ],
  providers: [provideIcons({ lucideCopy })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      *transloco="let t; prefix: 'admin.invites'"
      class="grid grid-cols-1 gap-6 md:grid-cols-2 [&>*]:min-w-0"
      data-testid="admin-invites"
    >
      <!-- min-w-0 above: a long e-mail in the list must truncate, not widen the column -->
      <form [formRoot]="f" class="card space-y-3 p-5">
        <div class="font-semibold">{{ t('new') }}</div>
        <app-form-error [state]="f()" />
        @if (groups().length === 1) {
          <label class="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              [checked]="addToGroup()"
              (change)="addToGroup.set(!addToGroup())"
            />
            {{ t('addToGroup', { name: groups()[0].name }) }}
          </label>
        } @else if (groups().length > 1) {
          <label class="block">
            <span class="label">{{ t('group') }}</span>
            <select class="input mt-1" (change)="groupId.set(+$any($event.target).value || null)">
              <option value="">{{ t('noGroup') }}</option>
              @for (g of groups(); track g.id) {
                <option [value]="g.id">{{ g.name }}</option>
              }
            </select>
          </label>
        }
        <label class="block">
          <span class="label">{{ t('email') }}</span>
          <input
            class="input mt-1"
            type="email"
            [formField]="f.email"
            [placeholder]="t('emailPlaceholder')"
          />
          <span class="text-muted-foreground text-xs">{{ t('emailHint') }}</span>
          <app-field-errors [state]="f.email()" />
        </label>
        <label class="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            [checked]="forExistingUser()"
            (change)="forExistingUser.set(!forExistingUser())"
          />
          {{ t('forExistingUser') }}
        </label>
        @if (!forExistingUser()) {
          <fieldset class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <legend class="label mb-1">{{ t('grants') }}</legend>
            <label class="flex items-center gap-2">
              <input
                type="checkbox"
                [checked]="movies()"
                (change)="movies.set(!movies())"
                data-testid="invite-movies"
              />
              {{ t('grantMovies') }}
            </label>
            <label class="flex items-center gap-2">
              <input
                type="checkbox"
                [checked]="shows()"
                (change)="shows.set(!shows())"
                data-testid="invite-shows"
              />
              {{ t('grantShows') }}
            </label>
          </fieldset>
        }
        <button hlmBtn type="submit" [disabled]="f().submitting()">{{ t('create') }}</button>
        @if (created(); as invite) {
          <div class="flex gap-2">
            <input
              class="input font-mono text-xs!"
              readonly
              [value]="invite.url"
              [attr.aria-label]="t('link')"
              data-testid="invite-link"
            />
            <button
              hlmBtn
              size="icon-sm"
              variant="secondary"
              type="button"
              [attr.aria-label]="t('copy')"
              (click)="copy(invite)"
            >
              <ng-icon name="lucideCopy" size="12" />
            </button>
          </div>
        }
        <p class="text-muted-foreground text-xs">{{ t('validity') }}</p>
      </form>

      <div>
        <div class="label mb-2">{{ t('list') }}</div>
        @for (invite of inviteList(); track invite.id) {
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b py-2 text-sm">
            <span class="min-w-0 flex-1 basis-40 truncate">{{
              invite.email ?? (multiGroup() && invite.group ? invite.group.name : t('invite'))
            }}</span>
            <span class="text-muted-foreground shrink-0 text-xs">
              @switch (invite.status) {
                @case ('pending') {
                  {{ t('daysLeft', { days: daysLeft(invite.expiresAt) }) }}
                }
                @default {
                  {{ t('status.' + invite.status) }}
                }
              }
            </span>
            @if (invite.status === 'pending') {
              <span class="flex shrink-0 items-center gap-3">
                <button
                  type="button"
                  class="text-muted-foreground"
                  [attr.aria-label]="t('copy')"
                  (click)="copy(invite)"
                >
                  <ng-icon name="lucideCopy" size="12" />
                </button>
                @if (invite.email) {
                  <button
                    type="button"
                    class="text-muted-foreground text-xs"
                    (click)="resend(invite)"
                  >
                    {{ t('resend') }}
                  </button>
                }
                <app-confirm-button
                  [question]="t('revokeConfirm')"
                  [action]="t('revokeYes')"
                  (confirmed)="revoke(invite)"
                >
                  {{ t('revoke') }}
                </app-confirm-button>
              </span>
            }
          </div>
        } @empty {
          @if (!pending()) {
            <p class="text-muted-foreground text-sm">{{ t('none') }}</p>
          }
        }
      </div>
    </section>
  `,
})
export class InvitesSection {
  private readonly api = inject(Api);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  protected readonly daysLeft = daysLeft;

  private readonly preload = inject(Preload);
  protected readonly invites = resource({ loader: () => this.preload.take(adminListInvites, {}) });
  private readonly groupList = resource({ loader: () => this.preload.take(adminListGroups, {}) });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly firstInvites = preloadedFor(() => [adminListInvites, {}] as const);
  private readonly firstGroups = preloadedFor(() => [adminListGroups, {}] as const);
  protected readonly inviteList = computed(
    () => valueOr(this.invites, null) ?? this.firstInvites() ?? [],
  );
  protected readonly groups = computed(
    () => valueOr(this.groupList, null) ?? this.firstGroups() ?? [],
  );
  protected readonly pending = computed(() => this.invites.isLoading() && !this.firstInvites());
  protected readonly multiGroup = computed(() => this.groups().length > 1);

  protected readonly addToGroup = signal(true);
  /** For someone who already has an account. */
  protected readonly forExistingUser = signal(false);
  protected readonly groupId = signal<number | null>(null);
  /** What the new account may see. */
  protected readonly movies = signal(true);
  protected readonly shows = signal(true);
  protected readonly created = signal<Invite | null>(null);

  private readonly model = signal({ email: '' });
  protected readonly f = form(this.model, (p) => email(p.email), {
    submission: {
      action: async (field) => {
        try {
          const groups = this.groups();
          const groupId =
            groups.length === 1
              ? this.addToGroup()
                ? groups[0].id
                : undefined
              : (this.groupId() ?? undefined);
          const invite = await this.api.invoke(adminCreateInvite, {
            body: {
              groupId,
              email: this.model().email.trim() || undefined,
              forExistingUser: this.forExistingUser(),
              permissions: [
                ...(this.movies() ? (['movies'] as const) : []),
                ...(this.shows() ? (['shows'] as const) : []),
              ],
            },
          });
          this.created.set(invite);
          this.invites.update((list) => [invite, ...(list ?? [])]);
          field().reset({ email: '' });
          return undefined;
        } catch (error) {
          return submitErrors(error, field);
        }
      },
    },
  });

  protected async copy(invite: Invite): Promise<void> {
    await navigator.clipboard.writeText(invite.url);
    this.notifier.success(this.transloco.translate('admin.invites.copied'));
  }

  protected async revoke(invite: Invite): Promise<void> {
    this.replace(await this.api.invoke(adminRevokeInvite, { id: invite.id }));
  }

  protected async resend(invite: Invite): Promise<void> {
    this.replace(await this.api.invoke(adminResendInvite, { id: invite.id }));
    this.notifier.success(
      this.transloco.translate('admin.invites.resent', { email: invite.email }),
    );
  }

  private replace(updated: Invite): void {
    this.invites.update((list) => list?.map((i) => (i.id === updated.id ? updated : i)));
  }
}
