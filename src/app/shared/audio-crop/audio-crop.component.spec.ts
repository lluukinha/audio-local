import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalController, provideIonicAngular } from '@ionic/angular/standalone';

import { AudioError } from '../../core/errors/audio-error';
import { MENSAGENS } from '../../core/i18n/mensagens';
import { AUDIO_LOCAL_NATIVE } from '../../core/native/audio-local-native';
import { AudioDecoderService } from '../../core/services/audio-decoder.service';
import { AudioPlayerService, PlayerState } from '../../core/services/audio-player.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { createFakeNativePlugin } from '../../testing/fake-native-plugin';
import { AudioCropComponent } from './audio-crop.component';
import { AudioCropService, OpcoesDeCorte } from './audio-crop.service';

describe('AudioCropComponent', () => {
  let fixture: ComponentFixture<AudioCropComponent>;
  let component: AudioCropComponent;
  let confirmar: jasmine.Spy;
  let dismiss: jasmine.Spy;
  let toggle: jasmine.Spy;
  let error: jasmine.Spy;
  let decodificar: jasmine.Spy;
  let ocupado: WritableSignal<boolean>;

  /** Áudio de 10 s. */
  async function abrir(opcoes: Partial<OpcoesDeCorte> = {}): Promise<void> {
    fixture = TestBed.createComponent(AudioCropComponent);
    component = fixture.componentInstance;
    component.opcoes = {
      arquivo: { relativePath: 'incoming/a.mp3', directory: 'cache', mimeType: 'audio/mpeg' },
      durationMs: 9990,
      textoConfirmar: 'salvar',
      confirmar,
      ...opcoes,
    };
    component.ocupado = ocupado;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function elemento<T extends HTMLElement>(id: string): T {
    return fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as T;
  }

  function clicar(id: string): void {
    elemento(id).click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    confirmar = jasmine.createSpy('confirmar').and.resolveTo(true);
    dismiss = jasmine.createSpy('dismiss').and.resolveTo(true);
    toggle = jasmine.createSpy('toggle').and.resolveTo();
    error = jasmine.createSpy('error').and.resolveTo();
    decodificar = jasmine.createSpy('decodificarMono').and.resolveTo(new Float32Array(80000).fill(0.5));
    ocupado = signal(false);
    TestBed.configureTestingModule({
      imports: [AudioCropComponent],
      providers: [
        provideIonicAngular(),
        { provide: ModalController, useValue: { dismiss } },
        { provide: AudioDecoderService, useValue: { decodificarMono: decodificar } },
        { provide: FeedbackService, useValue: { error } },
        {
          provide: AudioPlayerService,
          useValue: {
            toggle,
            stop: jasmine.createSpy('stop'),
            isPlaying: () => false,
            state: signal<PlayerState>({ status: 'idle', key: null, positionMs: 0, durationMs: null }),
          },
        },
      ],
    });
  });

  it('começa com o áudio inteiro e só libera o botão depois de uma mudança', async () => {
    await abrir();
    expect(component.fim()).toBe(10000);
    expect(elemento<HTMLButtonElement>('botao-confirmar-corte').disabled).toBeTrue();

    clicar('inicio1000');
    clicar('fim-100');
    expect(elemento('valor-inicio').textContent).toBe('0:01,0');
    expect(elemento('valor-fim').textContent).toBe('0:09,9');
    expect(elemento('duracao-trecho').textContent).toContain('0:08,9');
    clicar('botao-confirmar-corte');
    await fixture.whenStable();

    expect(confirmar).toHaveBeenCalledOnceWith({ startMs: 1000, endMs: 9900 });
    expect(dismiss).toHaveBeenCalled();
    expect(ocupado()).toBeFalse();
  });

  it('mantém as alças dentro do áudio e com um trecho mínimo', async () => {
    await abrir();
    component.ajustar('inicio', -5000);
    expect(component.inicio()).toBe(0);
    component.ajustar('inicio', 50000);
    expect(component.inicio()).toBe(9500);
    component.ajustar('fim', 50000);
    expect(component.fim()).toBe(10000);
    component.ajustar('fim', -50000);
    expect(component.fim()).toBe(10000);
  });

  it('move a alça mais próxima do toque e aceita o teclado', async () => {
    await abrir();
    const onda = elemento('onda');
    spyOn(onda, 'setPointerCapture');
    spyOn(onda, 'getBoundingClientRect').and.returnValue({ left: 0, width: 100 } as DOMRect);
    onda.dispatchEvent(new PointerEvent('pointerdown', { clientX: 20 }));
    onda.dispatchEvent(new PointerEvent('pointermove', { clientX: 30 }));
    onda.dispatchEvent(new PointerEvent('pointerup'));
    onda.dispatchEvent(new PointerEvent('pointermove', { clientX: 50 }));
    expect([component.inicio(), component.fim()]).toEqual([3000, 10000]);
    onda.dispatchEvent(new PointerEvent('pointerdown', { clientX: 80 }));
    expect([component.inicio(), component.fim()]).toEqual([3000, 8000]);

    elemento('alca-fim').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(component.fim()).toBe(7900);
  });

  it('toca só o trecho escolhido', async () => {
    await abrir({ intervalo: { startMs: 2000, endMs: 4000 } });
    clicar('botao-ouvir-trecho');
    expect(toggle.calls.mostRecent().args[0].trecho).toEqual({ startMs: 2000, endMs: 4000 });
  });

  it('avisa que voltou ao áudio inteiro com null', async () => {
    await abrir({ intervalo: { startMs: 0, endMs: 4000 } });
    component.ajustar('fim', 10000);
    await component.confirmar();
    expect(confirmar).toHaveBeenCalledOnceWith(null);
  });

  it('continua aberto quando o usuário cancela ou o corte falha', async () => {
    await abrir();
    component.ajustar('inicio', 1000);
    confirmar.and.resolveTo(false);
    await component.confirmar();
    expect(dismiss).not.toHaveBeenCalled();

    confirmar.and.rejectWith(new AudioError('CROP_FAILED'));
    await component.confirmar();
    expect(error).toHaveBeenCalledWith(MENSAGENS.cortarFalhou);
    expect(dismiss).not.toHaveBeenCalled();
    expect(component.podeConfirmar()).toBeTrue();
  });

  it('funciona sem a forma de onda e desiste quando a duração é desconhecida', async () => {
    decodificar.and.rejectWith(new AudioError('UNSUPPORTED_FORMAT'));
    await abrir();
    expect(component.fim()).toBe(9990);
    expect(dismiss).not.toHaveBeenCalled();

    await abrir({ durationMs: null });
    expect(error).toHaveBeenCalledWith(MENSAGENS.leituraFalhou);
    expect(dismiss).toHaveBeenCalled();
  });
});

describe('AudioCropService', () => {
  const arquivo = { relativePath: 'incoming/a.mp3', directory: 'cache' as const };

  function criar(trimAudio: jasmine.Spy): AudioCropService {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(),
        { provide: AUDIO_LOCAL_NATIVE, useValue: createFakeNativePlugin({ trimAudio }) },
      ],
    });
    return TestBed.inject(AudioCropService);
  }

  it('pede milissegundos inteiros ao plugin', async () => {
    const trimAudio = jasmine.createSpy('trimAudio').and.resolveTo({});
    await criar(trimAudio).cortar(arquivo, { startMs: 10.4, endMs: 99.6 });
    expect(trimAudio).toHaveBeenCalledOnceWith({ ...arquivo, startMs: 10, endMs: 100 });
  });

  it('traduz as falhas do plugin', async () => {
    const trimAudio = jasmine.createSpy('trimAudio').and.rejectWith(new Error('trim-failed'));
    const service = criar(trimAudio);
    const intervalo = { startMs: 0, endMs: 1000 };
    await expectAsync(service.cortar(arquivo, intervalo)).toBeRejectedWithError(
      AudioError,
      MENSAGENS.cortarFalhou,
    );
    trimAudio.and.rejectWith(new Error('no space'));
    await expectAsync(service.cortar(arquivo, intervalo)).toBeRejectedWithError(
      AudioError,
      MENSAGENS.semEspaco,
    );
  });
});
