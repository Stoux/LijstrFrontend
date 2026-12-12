import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Auth } from '../../core/auth/auth';
import { type Lang, Language } from '../../core/i18n/i18n';

@Component({
  selector: 'app-language-settings',
  imports: [TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      *transloco="let t; prefix: 'account.settings.language'"
      class="card max-w-xl space-y-3 p-5"
    >
      <div class="label">{{ t('label') }}</div>
      <div class="flex flex-wrap gap-2" role="radiogroup" [attr.aria-label]="t('label')">
        @for (option of options; track option.lang) {
          <button
            type="button"
            role="radio"
            class="chip px-4! py-2!"
            [class.chip-on]="language.current() === option.lang"
            [attr.aria-checked]="language.current() === option.lang"
            (click)="choose(option.lang)"
          >
            {{ option.flag }} {{ option.name }}
          </button>
        }
      </div>
      <p class="text-muted-foreground text-sm">{{ t('text') }}</p>
    </section>
  `,
})
export class LanguageSettings {
  private readonly auth = inject(Auth);
  protected readonly language = inject(Language);
  protected readonly options: { lang: Lang; flag: string; name: string }[] = [
    { lang: 'nl', flag: '🇳🇱', name: 'Nederlands' },
    { lang: 'en', flag: '🇬🇧', name: 'English' },
  ];

  protected choose(lang: Lang): void {
    void this.auth.setLanguage(lang);
  }
}
