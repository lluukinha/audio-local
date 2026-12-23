import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular/standalone';

import { BottomNavComponent } from './bottom-nav.component';

describe('BottomNavComponent', () => {
  let fixture: ComponentFixture<BottomNavComponent>;
  let nav: { navigateRoot: jasmine.Spy; navigateForward: jasmine.Spy };

  const botao = (id: string): HTMLButtonElement =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

  beforeEach(() => {
    nav = {
      navigateRoot: jasmine.createSpy('navigateRoot').and.resolveTo(true),
      navigateForward: jasmine.createSpy('navigateForward').and.resolveTo(true),
    };
    TestBed.configureTestingModule({ providers: [{ provide: NavController, useValue: nav }] });
    fixture = TestBed.createComponent(BottomNavComponent);
    fixture.componentRef.setInput('atual', 'audios');
    fixture.detectChanges();
  });

  it('marca a aba atual e não navega ao tocar nela', () => {
    expect(botao('aba-audios').getAttribute('aria-current')).toBe('page');
    expect(botao('aba-configuracoes').hasAttribute('aria-current')).toBeFalse();
    botao('aba-audios').click();
    expect(nav.navigateRoot).not.toHaveBeenCalled();
  });

  it('os botões só de ícone têm nome para leitores de tela', () => {
    const nomes = [...fixture.nativeElement.querySelectorAll('button')].map((b: HTMLElement) =>
      b.getAttribute('aria-label'),
    );
    expect(nomes).toEqual(['Meus áudios', 'Adicionar áudio', 'Configurações']);
  });

  it('abre as configurações e o cadastro', () => {
    botao('aba-configuracoes').click();
    expect(nav.navigateRoot).toHaveBeenCalledOnceWith('/configuracoes', { animated: false });
    botao('botao-adicionar').click();
    expect(nav.navigateForward).toHaveBeenCalledOnceWith('/audios/novo');
  });
});
