import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { MENSAGENS } from '../../core/i18n/mensagens';
import { LanguageService } from '../../core/services/language.service';
import { LayoutService } from '../../core/services/layout.service';
import { Lado, PreferencesService } from '../../core/services/preferences.service';
import { Tema, ThemeService } from '../../core/services/theme.service';
import { SettingsPage } from './settings.page';

describe('SettingsPage', () => {
  const language = { idioma: signal('pt'), escolher: jasmine.createSpy('escolherIdioma') };
  const theme = { tema: signal<Tema>('escuro'), escolher: jasmine.createSpy('escolherTema') };
  const dividido = signal(false);
  const preferencias = {
    reproduzirAoTocar: signal(true),
    ladoDaLista: signal<Lado>('esquerda'),
    definirReproduzirAoTocar: jasmine.createSpy('definirReproduzirAoTocar'),
    definirLadoDaLista: jasmine.createSpy('definirLadoDaLista'),
  };
  let fixture: ComponentFixture<SettingsPage>;

  const elemento = <T extends HTMLElement>(id: string): T | null =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`);
  const alternar = (id: string, checked: boolean) =>
    elemento(id)!.dispatchEvent(new CustomEvent('ionChange', { detail: { checked } }));

  beforeEach(() => {
    dividido.set(false);
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(),
        provideRouter([]),
        { provide: LanguageService, useValue: language },
        { provide: ThemeService, useValue: theme },
        { provide: LayoutService, useValue: { dividido } },
        { provide: PreferencesService, useValue: preferencias },
      ],
    });
    fixture = TestBed.createComponent(SettingsPage);
    fixture.detectChanges();
  });

  it('reflete e altera o tema e o idioma', () => {
    expect(elemento<HTMLInputElement>('alternar-tema')!.checked).toBeTrue();
    alternar('alternar-tema', false);
    expect(theme.escolher).toHaveBeenCalledOnceWith('claro');

    expect(elemento<HTMLInputElement>('idioma-pt')!.checked).toBeTrue();
    elemento('idioma-en')!.click();
    expect(language.escolher).toHaveBeenCalledOnceWith('en');
  });

  it('mostra a política de privacidade', () => {
    expect(elemento('politica')!.textContent).toContain(MENSAGENS.politicaTexto);
  });

  it('reflete e altera a reprodução ao tocar', () => {
    expect(elemento<HTMLInputElement>('alternar-reproduzir')!.checked).toBeTrue();
    alternar('alternar-reproduzir', false);
    expect(preferencias.definirReproduzirAoTocar).toHaveBeenCalledOnceWith(false);
  });

  it('só oferece a posição da lista quando a tela se divide', () => {
    expect(elemento('posicao-da-lista')).toBeNull();

    dividido.set(true);
    fixture.detectChanges();
    expect(elemento<HTMLInputElement>('lado-esquerda')!.checked).toBeTrue();
    elemento('lado-direita')!.click();
    expect(preferencias.definirLadoDaLista).toHaveBeenCalledOnceWith('direita');
  });
});
