import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { ModalController, provideIonicAngular } from '@ionic/angular/standalone';

import { AudioPlayerService } from '../../core/services/audio-player.service';
import { AudioRecorderService } from '../../core/services/audio-recorder.service';
import { AudioRepositoryService } from '../../core/services/audio-repository.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { RecorderPanelComponent } from './recorder-panel.component';

describe('RecorderPanelComponent no iOS', () => {
  const arquivo = {
    relativePath: 'recordings/test.m4a', durationMs: 2000, mimeType: 'audio/mp4',
    extension: 'm4a', sizeBytes: 1200,
  };

  function preparar() {
    spyOn(Capacitor, 'getPlatform').and.returnValue('ios');
    let ativa = false;
    const player = {
      state: () => ({ status: 'idle' }),
      isPlaying: () => ativa,
      isActive: () => ativa,
      toggle: jasmine.createSpy().and.callFake(async () => { ativa = !ativa; }),
      stop: jasmine.createSpy().and.callFake(() => { ativa = false; }),
    };
    const dismiss = jasmine.createSpy().and.resolveTo();
    const apagar = jasmine.createSpy().and.resolveTo();
    TestBed.configureTestingModule({
      imports: [RecorderPanelComponent],
      providers: [
        provideIonicAngular(),
        { provide: ModalController, useValue: { dismiss } },
        { provide: AudioPlayerService, useValue: player },
        { provide: AudioRecorderService, useValue: {
          autoStopped: () => null, status: () => 'idle', elapsedMs: () => 0, stop: async () => arquivo,
        } },
        { provide: AudioRepositoryService, useValue: { deleteTempFile: apagar } },
        { provide: FeedbackService, useValue: {} },
      ],
    });
    const fixture = TestBed.createComponent(RecorderPanelComponent);
    fixture.detectChanges();
    return { fixture, painel: fixture.componentInstance, player, apagar, dismiss };
  }

  it('centraliza o contador e oferece a prévia somente após parar', async () => {
    const { fixture, painel, player, apagar, dismiss } = preparar();
    const raiz = fixture.nativeElement;
    const botao = '[data-testid="botao-ouvir-gravacao"]';
    expect(raiz.querySelector(botao)).toBeNull();
    const ondas = raiz.querySelector('.ondas').getBoundingClientRect();
    const tempo = raiz.querySelector('.contador').getBoundingClientRect();
    expect(tempo.top + tempo.height / 2).toBeCloseTo(ondas.top + ondas.height / 2, 0);
    await painel.parar();
    fixture.detectChanges();
    raiz.querySelector(botao).click();
    expect(player.toggle).toHaveBeenCalledWith(jasmine.objectContaining({
      relativePath: arquivo.relativePath, directory: 'cache', mimeType: arquivo.mimeType,
    }));
    expect(dismiss).not.toHaveBeenCalled();
    await painel.usar();
    expect(player.stop).toHaveBeenCalledBefore(dismiss);
    expect(dismiss).toHaveBeenCalledWith(arquivo, 'use');
    expect(apagar).not.toHaveBeenCalled();
  });

  it('para a prévia antes de apagar o arquivo descartado', async () => {
    const { painel, player, apagar } = preparar();
    await painel.parar();
    await painel.alternarPrevia();
    await painel.descartar();
    expect(player.stop).toHaveBeenCalledBefore(apagar);
    expect(apagar).toHaveBeenCalledWith(arquivo.relativePath);
  });
});
