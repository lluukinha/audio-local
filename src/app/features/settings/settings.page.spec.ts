import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { MENSAGENS } from '../../core/i18n/mensagens';
import { LanguageService } from '../../core/services/language.service';
import { Tema, ThemeService } from '../../core/services/theme.service';
import { SettingsPage } from './settings.page';

describe('SettingsPage', () => {
  const language = { idioma: signal('pt'), escolher: jasmine.createSpy('escolherIdioma') };

  it('reflete e altera o tema e o idioma', () => {
    const tema = signal<Tema>('escuro');
    const escolher = jasmine.createSpy('escolher');
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(),
        provideRouter([]),
        { provide: LanguageService, useValue: language },
        { provide: ThemeService, useValue: { tema, escolher } },
      ],
    });
    const fixture = TestBed.createComponent(SettingsPage);
    fixture.detectChanges();

    const interruptor = fixture.nativeElement.querySelector('[data-testid="alternar-tema"]');
    expect(interruptor.checked).toBeTrue();
    interruptor.dispatchEvent(new CustomEvent('ionChange', { detail: { checked: false } }));
    expect(escolher).toHaveBeenCalledOnceWith('claro');

    const radio = (valor: string): HTMLInputElement =>
      fixture.nativeElement.querySelector(`[data-testid="idioma-${valor}"]`);
    expect(radio('pt').checked).toBeTrue();
    radio('en').click();
    expect(language.escolher).toHaveBeenCalledOnceWith('en');

    const politica = fixture.nativeElement.querySelector('[data-testid="politica"]');
    expect(politica.textContent).toContain(MENSAGENS.politicaTexto);
  });
});
