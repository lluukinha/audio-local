import { TEMA_STORAGE_KEY, ThemeService } from './theme.service';

describe('ThemeService', () => {
  let ouvinte: () => void;
  let sistema: { matches: boolean; addEventListener: (tipo: string, fn: () => void) => void };

  const criar = (): ThemeService => {
    const service = new ThemeService();
    service.init();
    return service;
  };
  const classeEscura = () => document.documentElement.classList.contains('escuro');

  beforeEach(() => {
    localStorage.removeItem(TEMA_STORAGE_KEY);
    sistema = { matches: true, addEventListener: (_tipo, fn) => (ouvinte = fn) };
    spyOn(window, 'matchMedia').and.returnValue(sistema as unknown as MediaQueryList);
  });

  afterEach(() => {
    localStorage.removeItem(TEMA_STORAGE_KEY);
    document.documentElement.classList.remove('escuro');
  });

  it('segue o sistema enquanto o usuário não escolhe', () => {
    const service = criar();
    expect(service.tema()).toBe('escuro');
    expect(classeEscura()).toBeTrue();

    sistema.matches = false;
    ouvinte();
    expect(service.tema()).toBe('claro');
    expect(classeEscura()).toBeFalse();
  });

  it('a escolha do usuário persiste e prevalece sobre o sistema', () => {
    criar().escolher('claro');
    expect(classeEscura()).toBeFalse();

    const reaberto = criar();
    expect(reaberto.tema()).toBe('claro');
    ouvinte();
    expect(reaberto.tema()).toBe('claro');
  });
});
