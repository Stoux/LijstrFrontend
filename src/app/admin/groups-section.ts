import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  resource,
  signal,
} from '@angular/core';
import { FormField, FormRoot, form, pattern, required } from '@angular/forms/signals';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus, lucideX } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { Api } from '../core/api/api';
import { adminAddGroupMember } from '../core/api/fn/admin/admin-add-group-member';
import { adminCreateGroup } from '../core/api/fn/admin/admin-create-group';
import { adminDeleteGroup } from '../core/api/fn/admin/admin-delete-group';
import { adminListGroups } from '../core/api/fn/admin/admin-list-groups';
import { adminListUsers } from '../core/api/fn/admin/admin-list-users';
import { adminRemoveGroupMember } from '../core/api/fn/admin/admin-remove-group-member';
import { adminUpdateGroup } from '../core/api/fn/admin/admin-update-group';
import type { AdminUser, Group, UpdateGroupRequest } from '../core/api/models';
import { apiContext } from '../core/http/api-context';
import { problemOf, submitErrors } from '../core/http/problem';
import { Preload, preloadedFor } from '../core/preload';
import { valueOr } from '../core/resource';
import { Avatar, initialsOf } from '../shared/ui/avatar';
import { FieldErrors, FormError } from '../shared/ui/form-errors';

export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

type Flag = 'moviesEnabled' | 'showsEnabled' | 'public';

@Component({
  selector: 'app-groups-section',
  imports: [
    FormRoot,
    FormField,
    NgIcon,
    TranslocoDirective,
    HlmButtonImports,
    HlmDropdownMenuImports,
    Avatar,
    FieldErrors,
    FormError,
  ],
  providers: [provideIcons({ lucidePlus, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      *transloco="let t; prefix: 'admin.groups'"
      class="grid gap-4 md:grid-cols-2"
      data-testid="admin-groups"
    >
      @for (g of groupList(); track g.id) {
        <div class="card p-5">
          <div class="flex items-center justify-between gap-2">
            @if (renaming() === g.id) {
              <input
                class="input"
                [value]="g.name"
                [attr.aria-label]="t('name')"
                (keydown.enter)="rename(g, $any($event.target).value)"
                (keydown.escape)="renaming.set(null)"
                (blur)="rename(g, $any($event.target).value)"
              />
            } @else {
              <div class="h-display truncate text-2xl">{{ g.name }}</div>
              <button
                hlmBtn
                size="sm"
                variant="secondary"
                type="button"
                class="shrink-0"
                (click)="renaming.set(g.id)"
              >
                {{ t('rename') }}
              </button>
            }
          </div>
          <div class="mt-3 space-y-2 text-sm">
            @for (flag of flags; track flag) {
              <div class="flex items-center justify-between">
                <span>{{ t('flag.' + flag) }}</span>
                <button
                  type="button"
                  role="switch"
                  class="toggle"
                  [attr.aria-label]="t('flag.' + flag)"
                  [attr.aria-checked]="g[flag]"
                  (click)="toggleFlag(g, flag)"
                ></button>
              </div>
            }
          </div>
          <div class="label mt-4">{{ t('members') }}</div>
          <div class="mt-2 flex flex-wrap gap-1.5">
            @for (m of g.members; track m.id) {
              <span class="chip py-1!">
                <app-avatar [initials]="m.initials" [seed]="m.id" [color]="m.color" [size]="16" />
                {{ m.displayName }}
                <button
                  type="button"
                  [attr.aria-label]="t('removeMember', { name: m.displayName })"
                  (click)="removeMember(g, m.id)"
                >
                  <ng-icon name="lucideX" size="10" />
                </button>
              </span>
            }
            <button
              type="button"
              class="chip py-1!"
              [hlmDropdownMenuTrigger]="addMenu"
              align="start"
            >
              <ng-icon name="lucidePlus" size="10" />{{ t('addMember') }}
            </button>
            <ng-template #addMenu>
              <hlm-dropdown-menu class="max-h-72 w-56">
                @for (u of candidates(g); track u.id) {
                  <button hlmDropdownMenuItem type="button" (triggered)="addMember(g, u)">
                    <app-avatar [initials]="initials(u)" [seed]="u.id" [size]="18" />{{
                      u.displayName
                    }}
                  </button>
                } @empty {
                  <div class="text-muted-foreground px-2 py-1.5 text-sm">{{ t('everyoneIn') }}</div>
                }
              </hlm-dropdown-menu>
            </ng-template>
          </div>
          @if (!g.members.length) {
            <div class="mt-4 border-t pt-3 text-sm" data-testid="group-delete">
              @if (refused().get(g.id); as reason) {
                <p class="text-bad text-xs" role="alert">{{ t('deleteRefused.' + reason) }}</p>
              } @else if (confirming() === g.id) {
                <p>{{ t('deleteConfirm', { name: g.name }) }}</p>
                <div class="mt-2 flex gap-2">
                  <button hlmBtn size="sm" variant="destructive" type="button" (click)="remove(g)">
                    {{ t('delete') }}
                  </button>
                  <button
                    hlmBtn
                    size="sm"
                    variant="secondary"
                    type="button"
                    (click)="confirming.set(null)"
                  >
                    {{ t('cancel') }}
                  </button>
                </div>
              } @else {
                <button type="button" class="text-bad text-xs" (click)="confirming.set(g.id)">
                  {{ t('deleteGroup') }}
                </button>
              }
            </div>
          }
        </div>
      }

      @if (creating()) {
        <form [formRoot]="f" class="card space-y-3 p-5">
          <div class="font-semibold">{{ t('new') }}</div>
          <app-form-error [state]="f()" />
          <label class="block">
            <span class="label">{{ t('name') }}</span>
            <input class="input mt-1" [formField]="f.name" (input)="syncSlug()" />
            <app-field-errors [state]="f.name()" />
          </label>
          <label class="block">
            <span class="label">{{ t('slug') }}</span>
            <input
              class="input mt-1 font-mono text-sm!"
              [formField]="f.slug"
              (input)="slugEdited()"
            />
            <span class="text-muted-foreground text-xs">/groep/{{ model().slug || '…' }}</span>
            <app-field-errors [state]="f.slug()" />
          </label>
          <div class="flex gap-2">
            <button hlmBtn type="submit" [disabled]="f().submitting()">{{ t('create') }}</button>
            <button hlmBtn variant="ghost" type="button" (click)="creating.set(false)">
              {{ t('cancel') }}
            </button>
          </div>
        </form>
      } @else {
        <button
          type="button"
          class="card text-muted-foreground flex items-center justify-center gap-2 border-dashed p-5"
          (click)="creating.set(true)"
        >
          <ng-icon name="lucidePlus" size="16" />{{ t('new') }}
        </button>
      }
    </section>
  `,
})
export class GroupsSection {
  private readonly api = inject(Api);
  protected readonly flags: readonly Flag[] = ['moviesEnabled', 'showsEnabled', 'public'];

  private readonly preload = inject(Preload);
  protected readonly groups = resource({ loader: () => this.preload.take(adminListGroups, {}) });
  private readonly users = resource({ loader: () => this.preload.take(adminListUsers, {}) });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly firstGroups = preloadedFor(() => [adminListGroups, {}] as const);
  private readonly firstUsers = preloadedFor(() => [adminListUsers, {}] as const);
  protected readonly groupList = computed(
    () => valueOr(this.groups, null) ?? this.firstGroups() ?? [],
  );
  private readonly activeUsers = computed(() =>
    (valueOr(this.users, null) ?? this.firstUsers() ?? []).filter((u) => !u.deactivated),
  );

  protected readonly renaming = signal<number | null>(null);
  protected readonly creating = signal(false);
  protected readonly confirming = signal<number | null>(null);
  /** Groups the backend wouldn't delete, with its reason. */
  protected readonly refused = signal<ReadonlyMap<number, 'group_not_empty' | 'group_in_use'>>(
    new Map(),
  );

  protected readonly model = signal({ name: '', slug: '' });
  private slugTouched = false;
  protected readonly f = form(
    this.model,
    (p) => {
      required(p.name);
      required(p.slug);
      pattern(p.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    },
    {
      submission: {
        action: async (field) => {
          try {
            const group = await this.api.invoke(adminCreateGroup, {
              body: { ...this.model(), public: false, moviesEnabled: true, showsEnabled: true },
            });
            this.groups.update((list) => [...(list ?? []), group]);
            this.creating.set(false);
            this.slugTouched = false;
            field().reset({ name: '', slug: '' });
            return undefined;
          } catch (error) {
            return submitErrors(error, field);
          }
        },
      },
    },
  );

  /** The slug follows the name until someone edits the slug itself. */
  protected syncSlug(): void {
    if (!this.slugTouched) {
      this.model.update((m) => ({ ...m, slug: slugify(m.name) }));
    }
  }

  protected slugEdited(): void {
    this.slugTouched = true;
  }

  protected initials(user: AdminUser): string {
    return initialsOf(user.displayName);
  }

  protected candidates(group: Group): AdminUser[] {
    const members = new Set(group.members.map((m) => m.id));
    return this.activeUsers().filter((u) => !members.has(u.id));
  }

  protected async rename(group: Group, name: string): Promise<void> {
    if (this.renaming() !== group.id) {
      return;
    }
    this.renaming.set(null);
    const trimmed = name.trim();
    if (trimmed && trimmed !== group.name) {
      await this.update(group, { name: trimmed });
    }
  }

  protected toggleFlag(group: Group, flag: Flag): Promise<void> {
    return this.update(group, { [flag]: !group[flag] });
  }

  protected async update(group: Group, body: UpdateGroupRequest): Promise<void> {
    this.replace(await this.api.invoke(adminUpdateGroup, { id: group.id, body }));
  }

  protected async addMember(group: Group, user: AdminUser): Promise<void> {
    this.replace(await this.api.invoke(adminAddGroupMember, { id: group.id, userId: user.id }));
  }

  protected async removeMember(group: Group, userId: number): Promise<void> {
    this.replace(await this.api.invoke(adminRemoveGroupMember, { id: group.id, userId }));
  }

  /** Only an empty group goes: no members, titles, lists, nights or stats (backend checks). */
  protected async remove(group: Group): Promise<void> {
    this.confirming.set(null);
    try {
      await this.api.invoke(
        adminDeleteGroup,
        { id: group.id },
        apiContext({ inline: ['conflict'] }),
      );
      this.groups.update((list) => list?.filter((g) => g.id !== group.id));
    } catch (error) {
      const reason = problemOf(error)?.reason;
      if (problemOf(error)?.errorCode !== 'conflict') throw error;
      this.refused.update((m) =>
        new Map(m).set(group.id, reason === 'group_in_use' ? 'group_in_use' : 'group_not_empty'),
      );
    }
  }

  private replace(updated: Group): void {
    this.groups.update((list) => list?.map((g) => (g.id === updated.id ? updated : g)));
  }
}
