import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { type RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { BehaviorSubject, combineLatest, of, switchMap } from 'rxjs';

/** Route `title` values are root translation keys; the tab title follows the active language. */
@Injectable({ providedIn: 'root' })
export class I18nTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly transloco = inject(TranslocoService);
  private readonly key = new BehaviorSubject<string | undefined>(undefined);

  constructor() {
    super();
    combineLatest([this.key, this.transloco.langChanges$])
      .pipe(switchMap(([key]) => (key ? this.transloco.selectTranslate<string>(key) : of(null))))
      .subscribe((text) => this.title.setTitle(text ? `${text} · Lijstr` : 'Lijstr'));
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.key.next(this.buildTitle(snapshot));
  }
}
