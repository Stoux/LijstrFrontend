import { Injectable, signal } from '@angular/core';
import { readPref, writePref } from '../prefs';

export type ThemeMode = 'dark' | 'light';

export function storedTheme(): ThemeMode {
  return readPref('theme') === 'light' ? 'light' : 'dark';
}

export function applyTheme(mode: ThemeMode): void {
  const root = document.documentElement;
  root.dataset['theme'] = mode;
  root.classList.toggle('dark', mode === 'dark');
}

@Injectable({ providedIn: 'root' })
export class Theme {
  private readonly _mode = signal<ThemeMode>(storedTheme());
  readonly mode = this._mode.asReadonly();

  set(mode: ThemeMode): void {
    this._mode.set(mode);
    applyTheme(mode);
    writePref('theme', mode);
  }

  toggle(): void {
    this.set(this._mode() === 'dark' ? 'light' : 'dark');
  }
}
