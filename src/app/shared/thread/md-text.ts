import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import type { UserRef } from '../../core/api/models';
import { type MdNode, parseMarkdown } from './markdown';

/**
 * A comment body in the limited markdown. `||spoilers||` stay blurred until tapped; `@username`
 * links to the profile when it's someone the server recognised (`mentions`).
 */
@Component({
  selector: 'app-md-text',
  imports: [NgTemplateOutlet, RouterLink, TranslocoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block break-words' },
  template: `
    <ng-container *transloco="let t; prefix: 'thread'">
      <ng-container
        *ngTemplateOutlet="list; context: { $implicit: nodes(), path: 'r' }"
      ></ng-container>

      <ng-template #list let-nodes let-path="path">
        @for (n of nodes; track $index) {
          @switch (n.t) {
            @case ('text') {
              {{ n.v }}
            }
            @case ('br') {
              <br />
            }
            @case ('mention') {
              @if (known(n.v)) {
                <a class="text-primary font-semibold" [routerLink]="['/profiel', n.v]"
                  >&#64;{{ n.v }}</a
                >
              } @else {
                &#64;{{ n.v }}
              }
            }
            @case ('b') {
              <b
                ><ng-container
                  *ngTemplateOutlet="list; context: { $implicit: n.c, path: path + $index }"
                ></ng-container
              ></b>
            }
            @case ('i') {
              <i
                ><ng-container
                  *ngTemplateOutlet="list; context: { $implicit: n.c, path: path + $index }"
                ></ng-container
              ></i>
            }
            @case ('spoiler') {
              @if (open().has(path + $index)) {
                <span class="bg-secondary rounded px-0.5"
                  ><ng-container
                    *ngTemplateOutlet="list; context: { $implicit: n.c, path: path + $index }"
                  ></ng-container
                ></span>
              } @else {
                <button
                  type="button"
                  class="bg-secondary rounded px-0.5 blur-[4px] select-none"
                  [attr.aria-label]="t('showSpoiler')"
                  data-testid="md-spoiler"
                  (click)="reveal(path + $index)"
                >
                  <ng-container
                    *ngTemplateOutlet="list; context: { $implicit: n.c, path: path + $index }"
                  ></ng-container>
                </button>
              }
            }
          }
        }
      </ng-template>
    </ng-container>
  `,
})
export class MdText {
  readonly text = input.required<string>();
  readonly mentions = input<readonly UserRef[] | null | undefined>(null);

  protected readonly nodes = computed<MdNode[]>(() => parseMarkdown(this.text()));
  protected readonly open = signal<ReadonlySet<string>>(new Set());
  private readonly usernames = computed(
    () => new Set((this.mentions() ?? []).map((u) => u.username.toLowerCase())),
  );

  protected known(username: string): boolean {
    return this.usernames().has(username.toLowerCase());
  }

  protected reveal(path: string): void {
    this.open.update((s) => new Set(s).add(path));
  }
}
