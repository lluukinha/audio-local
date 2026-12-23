import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { AppComponent } from './app.component';
import { AudioPlayerService } from './core/services/audio-player.service';
import { AudioRecorderService } from './core/services/audio-recorder.service';
import { AudioRepositoryService } from './core/services/audio-repository.service';
import { IncomingShareService } from './core/services/incoming-share.service';
import { LanguageService } from './core/services/language.service';

describe('AppComponent', () => {
  let repositoryStub: { init: jasmine.Spy; cleanupTempFiles: jasmine.Spy };
  let incomingStub: { initialize: jasmine.Spy; checkOnResume: jasmine.Spy };

  beforeEach(async () => {
    repositoryStub = {
      init: jasmine.createSpy('init').and.resolveTo(),
      cleanupTempFiles: jasmine.createSpy('cleanupTempFiles').and.resolveTo(),
    };
    incomingStub = {
      initialize: jasmine.createSpy('initialize').and.resolveTo(null),
      checkOnResume: jasmine.createSpy('checkOnResume').and.resolveTo(),
    };

    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideIonicAngular(),
        provideRouter([]),
        { provide: AudioRepositoryService, useValue: repositoryStub },
        // O idioma é global: fixo aqui para não vazar o do navegador para outros testes.
        { provide: LanguageService, useValue: { init: () => undefined } },
        { provide: IncomingShareService, useValue: incomingStub },
        {
          provide: AudioPlayerService,
          useValue: { pause: jasmine.createSpy('pause'), announcement: signal('') },
        },
        {
          provide: AudioRecorderService,
          useValue: { handleAppBackground: jasmine.createSpy('handleAppBackground').and.resolveTo() },
        },
      ],
    }).compileComponents();
  });

  it('cria o aplicativo e executa a inicialização', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance).toBeTruthy();
    expect(repositoryStub.init).toHaveBeenCalled();
    expect(incomingStub.initialize).toHaveBeenCalled();
    expect(repositoryStub.cleanupTempFiles).toHaveBeenCalled();
  });

  it('verifica a importação pendente antes de limpar os temporários', async () => {
    incomingStub.initialize.and.resolveTo({ tempRelativePath: 'incoming/pendente.mp3' });

    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(repositoryStub.cleanupTempFiles).toHaveBeenCalledWith(['incoming/pendente.mp3']);
  });
});
