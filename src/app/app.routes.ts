import { Routes } from '@angular/router';

import { unsavedChangesGuard } from './features/audio-create/unsaved-changes.guard';
import { splitViewGuard } from './features/audio-detail/split-view.guard';

export const routes: Routes = [
  {
    path: 'audios',
    loadComponent: () => import('./features/audio-list/audio-list.page').then((m) => m.AudioListPage),
  },
  {
    path: 'audios/novo',
    loadComponent: () =>
      import('./features/audio-create/audio-create.page').then((m) => m.AudioCreatePage),
    canDeactivate: [unsavedChangesGuard],
  },
  {
    path: 'audios/:id',
    loadComponent: () =>
      import('./features/audio-detail/audio-detail.page').then((m) => m.AudioDetailPage),
    canActivate: [splitViewGuard],
  },
  {
    path: 'configuracoes',
    loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage),
  },
  {
    path: '',
    redirectTo: 'audios',
    pathMatch: 'full',
  },
  {
    path: '**',
    redirectTo: 'audios',
  },
];
