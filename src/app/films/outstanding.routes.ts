import type { Routes } from '@angular/router';
import { filmsScope } from './films.routes';

export default [
  {
    path: '',
    providers: [filmsScope],
    title: 'nav.outstanding',
    loadComponent: () => import('./outstanding/outstanding-page').then((m) => m.OutstandingPage),
  },
] satisfies Routes;
