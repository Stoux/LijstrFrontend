import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideEye, lucideEyeOff } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { SocialApi } from '../data/social-api';
import {
  SPOILER_LEVELS,
  SPOILER_THINGS,
  type SpoilerLevel,
  type SpoilerSettings,
  type SpoilerThing,
} from '../data/social-models';
import { PRESETS, SpoilerPrefs, presetMatrix, presetOf, toggled } from '../data/spoilers';
import { socialScope } from '../social-scope';

/**
 * Settings › Spoilers (prototype settings.html): Streng / Normaal / Niks verbergen, the matrix
 * behind "Zelf instellen" (a table on desktop, chips per row on mobile); any change there makes
 * it custom. Saves on every change.
 */
@Component({
  selector: 'app-spoiler-settings',
  imports: [NgIcon, TranslocoDirective],
  providers: [socialScope, provideIcons({ lucideEye, lucideEyeOff })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      *transloco="let t; prefix: 'social.settings.spoilers'"
      class="card max-w-2xl p-5"
      data-testid="spoiler-settings"
    >
      <p class="text-muted-foreground mb-4 text-sm">{{ t('intro') }}</p>
      <div class="space-y-2" role="radiogroup">
        @for (p of presets; track p) {
          <button
            type="button"
            role="radio"
            class="card flex w-full items-start gap-3 p-3 text-left"
            [class.border-primary!]="current().preset === p"
            [attr.aria-checked]="current().preset === p"
            (click)="setPreset(p)"
          >
            <span
              class="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border-2"
              [class.border-primary]="current().preset === p"
            >
              @if (current().preset === p) {
                <span class="bg-primary size-2 rounded-full"></span>
              }
            </span>
            <span>
              <span class="block text-sm font-semibold">{{ t('presets.' + p) }}</span>
              <span class="text-muted-foreground block text-xs">{{
                t('presets.' + p + 'Text')
              }}</span>
            </span>
          </button>
        }
        @if (current().preset === 'custom') {
          <div class="text-primary px-1 text-xs font-semibold">{{ t('presets.custom') }}</div>
        }
      </div>

      <button type="button" class="link mt-4 text-sm" (click)="custom.set(!custom())">
        {{ custom() ? t('hideDetails') : t('customize') }}
      </button>
      @if (custom()) {
        <div class="mt-3">
          <table class="hidden w-full text-sm sm:table">
            <thead>
              <tr>
                <th class="label pb-2 text-left">{{ t('hide') }}</th>
                @for (l of levels; track l) {
                  <th class="label pb-2">{{ t('levels.' + l) }}</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (thing of things; track thing) {
                <tr class="border-t">
                  <td class="py-2.5">{{ t('things.' + thing) }}</td>
                  @for (l of levels; track l) {
                    <td class="text-center">
                      <button
                        type="button"
                        role="switch"
                        class="toggle mx-auto"
                        [attr.aria-checked]="current().matrix[thing][l]"
                        [attr.aria-label]="
                          t('toggle', { thing: t('things.' + thing), level: t('levels.' + l) })
                        "
                        (click)="flip(thing, l)"
                      ></button>
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
          <div class="divide-y sm:hidden">
            @for (thing of things; track thing) {
              <div class="py-3">
                <div class="mb-2 text-sm">{{ t('things.' + thing) }}</div>
                <div class="flex gap-1.5">
                  @for (l of levels; track l) {
                    <button
                      type="button"
                      class="chip flex-1 justify-center py-1!"
                      [class.chip-on]="current().matrix[thing][l]"
                      [attr.aria-pressed]="current().matrix[thing][l]"
                      [attr.aria-label]="
                        t('toggle', { thing: t('things.' + thing), level: t('levels.' + l) })
                      "
                      (click)="flip(thing, l)"
                    >
                      <ng-icon
                        [name]="current().matrix[thing][l] ? 'lucideEyeOff' : 'lucideEye'"
                        size="11"
                      />
                      {{ t('levels.' + l) }}
                    </button>
                  }
                </div>
              </div>
            }
            <p class="text-muted-foreground pt-3 text-xs">{{ t('marked') }}</p>
          </div>
        </div>
      }
    </section>
  `,
})
export class SpoilerSettingsSection {
  private readonly api = inject(SocialApi);
  private readonly prefs = inject(SpoilerPrefs);
  protected readonly presets = PRESETS;
  protected readonly things = SPOILER_THINGS;
  protected readonly levels = SPOILER_LEVELS;
  protected readonly custom = signal(false);
  protected readonly current = computed(() => this.prefs.settings());

  protected setPreset(preset: (typeof PRESETS)[number]): void {
    void this.save({ preset, matrix: presetMatrix(preset) });
  }

  protected flip(thing: SpoilerThing, level: SpoilerLevel): void {
    const matrix = toggled(this.current().matrix, thing, level);
    void this.save({ preset: presetOf(matrix), matrix });
  }

  private async save(next: SpoilerSettings): Promise<void> {
    const before = this.current();
    this.prefs.set(next);
    try {
      this.prefs.set(await this.api.saveSpoilers(next));
    } catch (error) {
      this.prefs.set(before);
      throw error;
    }
  }
}
