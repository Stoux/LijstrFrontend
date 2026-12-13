import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { TranslocoDirective, TranslocoService, translateObjectSignal } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { adminAuditLog } from '../core/api/fn/admin/admin-audit-log';
import { adminUndoAudit } from '../core/api/fn/admin/admin-undo-audit';
import type { AuditEntry, AuditPage, TitleSummary, UserRef } from '../core/api/models';
import { Language } from '../core/i18n/i18n';
import { Avatar } from '../shared/ui/avatar';
import { RelativeTimePipe } from '../shared/ui/relative-time.pipe';

const AREAS = ['all', 'title', 'unmatched', 'user', 'invite', 'group', 'job'] as const;
type Area = (typeof AREAS)[number];

type Texts = Record<string, Record<string, string> | undefined>;

/** Admin actions, newest first, 50 at a time; merge, rematch and discard can be undone. */
@Component({
  selector: 'app-audit-section',
  imports: [TranslocoDirective, HlmButtonImports, Avatar, RelativeTimePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section *transloco="let t; prefix: 'admin.audit'" data-testid="admin-audit">
      <div class="mb-3 flex flex-wrap gap-1.5" role="group">
        @for (a of areas; track a) {
          <button
            type="button"
            class="chip py-1!"
            [class.chip-on]="area() === a"
            [attr.aria-pressed]="area() === a"
            (click)="area.set(a)"
          >
            {{ t('filter.' + a) }}
          </button>
        }
      </div>
      @for (e of entries(); track e.id) {
        @let actor = user(e.actorId);
        <div class="flex items-start gap-3 border-b py-2.5 text-sm" data-testid="audit-entry">
          @if (actor) {
            <app-avatar
              [initials]="actor.initials"
              [seed]="actor.id"
              [color]="actor.color"
              [size]="24"
            />
          } @else {
            <span class="bg-secondary size-6 shrink-0 rounded-full"></span>
          }
          <div class="min-w-0 flex-1">
            <div>
              <b>{{ actor?.displayName ?? t('system') }}</b> {{ describe(e) }}
              @if (target(e); as label) {
                <span class="text-muted-foreground">· {{ label }}</span>
              }
            </div>
            <div class="text-muted-foreground text-xs">
              {{ e.at | relativeTime: lang() }}
              @if (e.undoneBy) {
                · {{ t('undone') }}
              }
            </div>
          </div>
          @if (e.undoable && !e.undoneBy) {
            <button
              type="button"
              class="link shrink-0 text-xs"
              [disabled]="busy()"
              (click)="undo(e)"
            >
              {{ t('undo') }}
            </button>
          }
        </div>
      } @empty {
        @if (!loading()) {
          <p class="text-muted-foreground text-sm">{{ t('none') }}</p>
        }
      }
      @if (more()) {
        <button
          hlmBtn
          size="sm"
          variant="secondary"
          class="mt-3"
          type="button"
          [disabled]="loading()"
          (click)="next()"
        >
          {{ t('more') }}
        </button>
      }
      <p class="text-muted-foreground mt-3 text-xs">{{ t('footnote') }}</p>
    </section>
  `,
})
export class AuditSection {
  private readonly api = inject(Api);
  private readonly transloco = inject(TranslocoService);
  protected readonly lang = inject(Language).current;
  protected readonly areas = AREAS;
  private readonly actionTexts = translateObjectSignal('audit.action');

  protected readonly area = signal<Area>('all');
  protected readonly entries = signal<AuditEntry[]>([]);
  private readonly users = signal<Record<string, UserRef>>({});
  private readonly titles = signal<Record<string, TitleSummary>>({});
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  /** A full page came back, so there may be older ones. */
  protected readonly more = signal(false);

  constructor() {
    effect(() => void this.load(this.area(), null));
  }

  protected user(id: number | null | undefined): UserRef | null {
    return id === null || id === undefined ? null : (this.users()[id] ?? null);
  }

  /** "voegde titels samen"; an undo reads "draaide terug: …"; unknown actions as they are. */
  protected describe(e: AuditEntry): string {
    const undo = e.action.endsWith('.undo');
    const base = undo ? e.action.slice(0, -'.undo'.length) : e.action;
    const [area, verb] = base.split('.');
    const text = (this.actionTexts() as Texts)?.[area]?.[verb] ?? base;
    return undo ? this.transloco.translate('admin.audit.undoOf', { what: text }) : text;
  }

  protected target(e: AuditEntry): string | null {
    const id = e.target.id;
    if (id === null || id === undefined) return null;
    if (e.target.kind === 'title') return this.titles()[id]?.displayTitle ?? `#${id}`;
    if (e.target.kind === 'user') return this.users()[id]?.displayName ?? `#${id}`;
    return `${e.target.kind} #${id}`;
  }

  protected next(): void {
    const last = this.entries().at(-1);
    if (last) void this.load(this.area(), last.id);
  }

  protected async undo(e: AuditEntry): Promise<void> {
    this.busy.set(true);
    try {
      await this.api.invoke(adminUndoAudit, { id: e.id });
      await this.load(this.area(), null);
    } finally {
      this.busy.set(false);
    }
  }

  private async load(area: Area, before: number | null): Promise<void> {
    this.loading.set(true);
    try {
      const page: AuditPage = await this.api.invoke(adminAuditLog, {
        ...(area === 'all' ? {} : { area }),
        ...(before === null ? {} : { before }),
      });
      if (area !== this.area()) return;
      this.entries.update((list) => (before === null ? page.entries : [...list, ...page.entries]));
      this.users.update((u) => ({ ...u, ...page.users }));
      this.titles.update((t) => ({ ...t, ...page.titles }));
      this.more.set(page.entries.length >= 50);
    } finally {
      this.loading.set(false);
    }
  }
}
