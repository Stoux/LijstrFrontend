import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    loadComponent: () => import('./vlist-spike-page').then((m) => m.VlistSpikePage),
  },
  {
    path: ':id',
    loadComponent: () => import('./vlist-spike-detail').then((m) => m.VlistSpikeDetail),
  },
] satisfies Routes;
