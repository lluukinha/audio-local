import {
  LADO_DA_LISTA_KEY,
  PreferencesService,
  REPRODUZIR_AO_TOCAR_KEY,
} from './preferences.service';

describe('PreferencesService', () => {
  const limpar = () => {
    localStorage.removeItem(REPRODUZIR_AO_TOCAR_KEY);
    localStorage.removeItem(LADO_DA_LISTA_KEY);
  };
  beforeEach(limpar);
  afterEach(limpar);

  it('começa reproduzindo ao tocar e com a lista à esquerda', () => {
    const service = new PreferencesService();
    expect(service.reproduzirAoTocar()).toBeTrue();
    expect(service.ladoDaLista()).toBe('esquerda');
  });

  it('aplica as escolhas na hora e as mantém ao reabrir o app', () => {
    const service = new PreferencesService();
    service.definirReproduzirAoTocar(false);
    service.definirLadoDaLista('direita');
    for (const atual of [service, new PreferencesService()]) {
      expect(atual.reproduzirAoTocar()).toBeFalse();
      expect(atual.ladoDaLista()).toBe('direita');
    }

    service.definirReproduzirAoTocar(true);
    service.definirLadoDaLista('esquerda');
    const reaberto = new PreferencesService();
    expect(reaberto.reproduzirAoTocar()).toBeTrue();
    expect(reaberto.ladoDaLista()).toBe('esquerda');
  });
});
