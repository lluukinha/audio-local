import { CanDeactivateFn } from '@angular/router';

import type { AudioCreatePage } from './audio-create.page';

/**
 * Antes de sair da tela de cadastro com alterações não salvas, pede
 * confirmação. Ao descartar, a própria tela apaga os temporários criados.
 */
export const unsavedChangesGuard: CanDeactivateFn<AudioCreatePage> = (component) =>
  component.confirmarSaida();
