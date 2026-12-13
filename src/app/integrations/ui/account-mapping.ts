import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  resource,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowRight, lucideCheck, lucideX } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { listConnectionAccounts } from '../../core/api/fn/integrations/list-connection-accounts';
import { mapConnectionAccount } from '../../core/api/fn/integrations/map-connection-account';
import type { AccountView, MappingState, UserRef } from '../../core/api/models';
import { Avatar } from '../../shared/ui/avatar';

/**
 * Server account → Lijstr person (OPEN-QUESTIONS §27): suggestions on name / e-mail confirmed
 * with ✓, × to pick someone else, unmatched ones get a select. Each change saves right away.
 */
@Component({
  selector: 'app-account-mapping',
  imports: [NgIcon, TranslocoDirective, HlmButtonImports, Avatar],
  providers: [provideIcons({ lucideArrowRight, lucideCheck, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ng-container *transloco="let t; prefix: 'integrations.accounts'">
      <div class="divide-y" data-testid="account-mapping">
        @for (a of accounts(); track a.serverUserId) {
          <div class="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5" data-testid="account-row">
            <span class="w-24 truncate font-mono text-xs sm:w-28">{{ a.serverUserName }}</span>
            <ng-icon name="lucideArrowRight" size="12" class="text-muted-foreground" />
            @if (a.user && a.state !== 'rejected') {
              <span class="flex min-w-0 flex-1 items-center gap-2 text-sm">
                <app-avatar
                  [initials]="a.user.initials"
                  [seed]="a.user.id"
                  [color]="a.user.color"
                  [size]="22"
                />
                <span class="min-w-0 leading-tight">
                  <b class="block truncate">{{ a.user.displayName }}</b>
                  @if (a.state === 'suggested') {
                    <span class="text-muted-foreground block text-xs">{{ t('suggested') }}</span>
                  } @else {
                    <span class="text-good block text-xs">{{ t('linked') }}</span>
                  }
                </span>
              </span>
              @if (a.state === 'suggested') {
                <span class="ml-auto flex gap-1">
                  <button
                    hlmBtn
                    variant="secondary"
                    size="sm"
                    type="button"
                    [attr.aria-label]="t('confirm', { name: a.serverUserName })"
                    (click)="set(a, 'confirmed', a.user.id)"
                  >
                    <ng-icon name="lucideCheck" size="12" />
                  </button>
                  <button
                    hlmBtn
                    variant="secondary"
                    size="sm"
                    type="button"
                    [attr.aria-label]="t('reject', { name: a.serverUserName })"
                    (click)="set(a, 'rejected', null)"
                  >
                    <ng-icon name="lucideX" size="12" />
                  </button>
                </span>
              }
            } @else {
              <select
                #pick
                class="input min-w-0 flex-1 py-1! text-sm!"
                [attr.aria-label]="t('pick', { name: a.serverUserName })"
                (change)="pickUser(a, pick.value)"
              >
                <option value="">{{ t('none') }}</option>
                @for (u of people(); track u.id) {
                  <option [value]="u.id">{{ u.displayName }}</option>
                }
              </select>
            }
          </div>
        } @empty {
          <p class="text-muted-foreground py-2 text-sm">{{ t('empty') }}</p>
        }
      </div>
      @if (open() > 0) {
        <button type="button" class="link mt-3 text-sm" (click)="confirmAll()">
          {{ t('confirmAll', { n: open() }) }}
        </button>
      }
    </ng-container>
  `,
})
export class AccountMapping {
  readonly connectionId = input.required<number>();
  /** Who you can link: the candidates from `/connections/candidates`. */
  readonly people = input.required<readonly UserRef[]>();

  private readonly api = inject(Api);
  private readonly loaded = resource({
    params: () => this.connectionId(),
    loader: ({ params }) => this.api.invoke(listConnectionAccounts, { id: params }),
  });
  protected readonly accounts = linkedSignal<AccountView[]>(() =>
    this.loaded.hasValue() ? (this.loaded.value() ?? []) : [],
  );
  protected readonly open = computed(
    () => this.accounts().filter((a) => a.state === 'suggested' && a.user).length,
  );

  protected async set(a: AccountView, state: MappingState, userId: number | null): Promise<void> {
    this.accounts.set(
      await this.api.invoke(mapConnectionAccount, {
        id: this.connectionId(),
        serverUserId: a.serverUserId,
        body: { state, userId },
      }),
    );
  }

  protected pickUser(a: AccountView, value: string): void {
    void (value ? this.set(a, 'confirmed', Number(value)) : this.set(a, 'rejected', null));
  }

  protected async confirmAll(): Promise<void> {
    for (const a of this.accounts().filter((x) => x.state === 'suggested' && x.user)) {
      await this.set(a, 'confirmed', a.user?.id ?? null);
    }
  }
}
