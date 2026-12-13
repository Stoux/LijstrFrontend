import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Api } from '../core/api/api';
import { adminListUsers } from '../core/api/fn/admin/admin-list-users';
import { adminUpdateUser } from '../core/api/fn/admin/admin-update-user';
import type { AdminUser, UpdateUserRequest } from '../core/api/models';
import { Auth, type Permission } from '../core/auth/auth';
import { Preload, preloadedFor } from '../core/preload';
import { valueOr } from '../core/resource';
import { Avatar, initialsOf } from '../shared/ui/avatar';
import { ConfirmButton } from '../shared/ui/confirm-button';

export const PERMISSIONS: readonly Permission[] = ['movies', 'shows', 'integrations', 'admin'];

@Component({
  selector: 'app-users-section',
  imports: [NgTemplateOutlet, TranslocoDirective, Avatar, ConfirmButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section *transloco="let t; prefix: 'admin.users'" data-testid="admin-users">
      <table class="hidden w-full text-sm md:table">
        <thead>
          <tr class="text-left">
            <th class="label py-2">{{ t('user') }}</th>
            @for (p of permissions; track p) {
              <th class="label text-center">{{ t('perm.' + p) }}</th>
            }
            <th class="label">{{ t('status') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (u of list(); track u.id) {
            <tr class="border-t">
              <td class="py-2.5">
                <div class="flex items-center gap-2">
                  <app-avatar [initials]="initials(u)" [seed]="u.id" [size]="26" />
                  <div class="min-w-0">
                    <div class="truncate font-semibold">{{ u.displayName }}</div>
                    <div class="text-muted-foreground text-xs">&#64;{{ u.username }}</div>
                  </div>
                </div>
              </td>
              @for (p of permissions; track p) {
                <td class="text-center">
                  <button
                    type="button"
                    role="switch"
                    class="toggle mx-auto"
                    [attr.aria-checked]="u.permissions.includes(p)"
                    [attr.aria-label]="t('permFor', { perm: t('perm.' + p), name: u.displayName })"
                    [disabled]="locked(u, p)"
                    (click)="togglePermission(u, p)"
                  ></button>
                </td>
              }
              <td>
                <ng-container
                  [ngTemplateOutlet]="status"
                  [ngTemplateOutletContext]="{ $implicit: u, cls: 'chip' }"
                />
              </td>
            </tr>
          }
        </tbody>
      </table>

      <div class="divide-y md:hidden">
        @for (u of list(); track u.id) {
          <div class="py-3">
            <div class="flex items-center gap-2">
              <app-avatar [initials]="initials(u)" [seed]="u.id" />
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm font-semibold">{{ u.displayName }}</div>
                <div class="text-muted-foreground truncate text-xs">&#64;{{ u.username }}</div>
              </div>
              <ng-container
                [ngTemplateOutlet]="status"
                [ngTemplateOutletContext]="{ $implicit: u, cls: 'chip py-0.5! text-[11px]!' }"
              />
            </div>
            <div class="mt-2 flex gap-1.5">
              @for (p of permissions; track p) {
                <button
                  type="button"
                  class="chip flex-1 justify-center py-1! text-[11px]!"
                  [class.chip-on]="u.permissions.includes(p)"
                  [attr.aria-pressed]="u.permissions.includes(p)"
                  [disabled]="locked(u, p)"
                  (click)="togglePermission(u, p)"
                >
                  {{ t('perm.' + p) }}
                </button>
              }
            </div>
          </div>
        }
      </div>
      <p class="text-muted-foreground mt-3 text-xs">{{ t('footnote') }}</p>

      <!-- Deactivating asks first; bringing someone back doesn't. -->
      <ng-template #status let-u let-cls="cls">
        @if (u.deactivated) {
          <button
            type="button"
            [class]="cls + ' text-bad'"
            [disabled]="isMe(u)"
            (click)="toggleDeactivated(u)"
          >
            {{ t('deactivated') }}
          </button>
        } @else {
          <app-confirm-button
            [linkClass]="cls"
            [disabled]="isMe(u)"
            [question]="t('deactivateConfirm', { name: u.displayName })"
            [action]="t('deactivateYes')"
            (confirmed)="toggleDeactivated(u)"
          >
            {{ t('active') }}
          </app-confirm-button>
        }
      </ng-template>
    </section>
  `,
})
export class UsersSection {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly permissions = PERMISSIONS;

  private readonly preload = inject(Preload);
  protected readonly users = resource({ loader: () => this.preload.take(adminListUsers, {}) });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => [adminListUsers, {}] as const);
  protected readonly list = computed(() => valueOr(this.users, null) ?? this.first() ?? []);

  protected initials(user: AdminUser): string {
    return initialsOf(user.displayName);
  }

  protected isMe(user: AdminUser): boolean {
    return user.id === this.auth.me()?.id;
  }

  /** You can't take your own admin away (there might be no one left to give it back). */
  protected locked(user: AdminUser, permission: Permission): boolean {
    return permission === 'admin' && this.isMe(user);
  }

  protected togglePermission(user: AdminUser, permission: Permission): Promise<void> {
    const permissions = user.permissions.includes(permission)
      ? user.permissions.filter((p) => p !== permission)
      : [...user.permissions, permission];
    return this.patch(user, { permissions });
  }

  protected toggleDeactivated(user: AdminUser): Promise<void> {
    return this.patch(user, { deactivated: !user.deactivated });
  }

  private async patch(user: AdminUser, body: UpdateUserRequest): Promise<void> {
    const updated = await this.api.invoke(adminUpdateUser, { id: user.id, body });
    this.users.update((list) => list?.map((u) => (u.id === updated.id ? updated : u)));
  }
}
