import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Auth } from '../../core/auth/auth';

@Component({
  selector: 'app-privacy-settings',
  imports: [TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      *transloco="let t; prefix: 'account.settings.privacy'"
      class="card max-w-xl space-y-4 p-5"
    >
      <div class="flex items-center justify-between gap-4">
        <div>
          <div class="text-sm font-semibold">{{ t('publicProfile') }}</div>
          <div class="text-muted-foreground text-xs">{{ t('publicProfileText') }}</div>
        </div>
        <button
          type="button"
          role="switch"
          class="toggle shrink-0"
          [attr.aria-label]="t('publicProfile')"
          [attr.aria-checked]="profilePublic()"
          [disabled]="saving()"
          (click)="toggle()"
        ></button>
      </div>
    </section>
  `,
})
export class PrivacySettings {
  private readonly auth = inject(Auth);
  protected readonly profilePublic = computed(() => this.auth.me()?.profilePublic ?? false);
  protected readonly saving = signal(false);

  protected async toggle(): Promise<void> {
    this.saving.set(true);
    try {
      await this.auth.update({ profilePublic: !this.profilePublic() });
    } finally {
      this.saving.set(false);
    }
  }
}
