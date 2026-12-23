import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  convertToParamMap,
  provideRouter,
  RouterStateSnapshot,
} from '@angular/router';

import { LayoutService } from '../../core/services/layout.service';
import { splitViewGuard } from './split-view.guard';

describe('splitViewGuard', () => {
  function executar(dividido: boolean) {
    const selecionar = jasmine.createSpy('selecionar');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: LayoutService, useValue: { dividido: signal(dividido), selecionar } },
      ],
    });
    const rota = { paramMap: convertToParamMap({ id: 'a' }) } as ActivatedRouteSnapshot;
    const resultado = TestBed.runInInjectionContext(() =>
      splitViewGuard(rota, {} as RouterStateSnapshot),
    );
    return { resultado, selecionar };
  }

  it('abre a página de detalhes em telas comuns', () => {
    const { resultado, selecionar } = executar(false);
    expect(resultado).toBeTrue();
    expect(selecionar).not.toHaveBeenCalled();
  });

  it('com a tela dividida, seleciona o áudio e vai para a lista', () => {
    const { resultado, selecionar } = executar(true);
    expect(String(resultado)).toBe('/audios');
    expect(selecionar).toHaveBeenCalledOnceWith('a');
  });
});
