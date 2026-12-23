import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { Tema, ThemeService } from '../../core/services/theme.service';
import { SettingsPage } from './settings.page';

describe('SettingsPage', () => {
  it('o interruptor reflete o tema e o altera', () => {
    const tema = signal<Tema>('escuro');
    const escolher = jasmine.createSpy('escolher');
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(),
        provideRouter([]),
        { provide: ThemeService, useValue: { tema, escolher } },
      ],
    });
    const fixture = TestBed.createComponent(SettingsPage);
    fixture.detectChanges();

    const interruptor = fixture.nativeElement.querySelector('[data-testid="alternar-tema"]');
    expect(interruptor.checked).toBeTrue();
    interruptor.dispatchEvent(new CustomEvent('ionChange', { detail: { checked: false } }));
    expect(escolher).toHaveBeenCalledOnceWith('claro');
  });
});
