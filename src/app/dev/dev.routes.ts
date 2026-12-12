import type { Routes } from '@angular/router';

/**
 * Dev-only pages (spikes, fixtures). Production builds replace this file with
 * `dev.routes.prod.ts` (angular.json `fileReplacements`), so none of it ships.
 */
export const devRoutes: Routes = [
  { path: 'dev/lijst', loadChildren: () => import('./vlist-spike/vlist-spike.routes') },
];
