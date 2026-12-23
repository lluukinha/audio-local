import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { LayoutService } from '../../core/services/layout.service';

/** Com a tela dividida, os detalhes abrem ao lado da lista, e não em uma página própria. */
export const splitViewGuard: CanActivateFn = (route) => {
  const layout = inject(LayoutService);
  const id = route.paramMap.get('id');
  if (!layout.dividido() || !id) {
    return true;
  }
  layout.selecionar(id);
  return inject(Router).parseUrl('/audios');
};
