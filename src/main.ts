import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { initSentry } from './app/core/errors/error-reporting';
import { applyTheme, storedTheme } from './app/core/theme/theme';

applyTheme(storedTheme());
initSentry();

bootstrapApplication(App, appConfig).catch((err: unknown) => console.error(err));
