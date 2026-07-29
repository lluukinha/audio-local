import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { ModalController, provideIonicAngular } from '@ionic/angular/standalone';

import { MENSAGENS } from '../../core/i18n/mensagens';
import { AttachedAudio, AudioItem } from '../../core/models/audio-item.model';
import { AudioFilePickerService } from '../../core/services/audio-file-picker.service';
import { AudioPlayerService } from '../../core/services/audio-player.service';
import { AudioRepositoryService } from '../../core/services/audio-repository.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { IncomingShareService } from '../../core/services/incoming-share.service';
import { AudioCreatePage } from './audio-create.page';

function buildAttached(overrides: Partial<AttachedAudio> = {}): AttachedAudio {
  return {
    tempRelativePath: 'incoming/temp.mp3',
    originalFileName: 'mensagem.mp3',
    mimeType: 'audio/mpeg',
    extension: 'mp3',
    sizeBytes: 100,
    durationMs: 1500,
    source: 'file-picker',
    ...overrides,
  };
}

describe('AudioCreatePage', () => {
  let fixture: ComponentFixture<AudioCreatePage>;
  let component: AudioCreatePage;
  let repositoryStub: {
    saveAudio: jasmine.Spy;
    deleteTempFile: jasmine.Spy;
  };
  let feedbackStub: {
    confirm: jasmine.Spy;
    success: jasmine.Spy;
    error: jasmine.Spy;
    info: jasmine.Spy;
  };
  let router: Router;

  const itemSalvo: AudioItem = {
    id: 'novo-id',
    name: 'Recado',
    originalFileName: 'mensagem.mp3',
    storedFileName: 'novo-id.mp3',
    relativePath: 'audio-library/files/novo-id.mp3',
    mimeType: 'audio/mpeg',
    extension: 'mp3',
    sizeBytes: 100,
    addedAt: '2026-07-18T12:00:00.000Z',
    source: 'file-picker',
  };

  beforeEach(async () => {
    repositoryStub = {
      saveAudio: jasmine.createSpy('saveAudio').and.resolveTo(itemSalvo),
      deleteTempFile: jasmine.createSpy('deleteTempFile').and.resolveTo(),
    };
    feedbackStub = {
      confirm: jasmine.createSpy('confirm').and.resolveTo(true),
      success: jasmine.createSpy('success').and.resolveTo(),
      error: jasmine.createSpy('error').and.resolveTo(),
      info: jasmine.createSpy('info').and.resolveTo(),
    };

    await TestBed.configureTestingModule({
      imports: [AudioCreatePage],
      providers: [
        provideIonicAngular(),
        provideRouter([]),
        { provide: AudioRepositoryService, useValue: repositoryStub },
        { provide: AudioFilePickerService, useValue: { pick: jasmine.createSpy('pick') } },
        {
          provide: IncomingShareService,
          useValue: { pending: signal<AttachedAudio | null>(null), consumePending: () => null },
        },
        {
          provide: AudioPlayerService,
          useValue: {
            toggle: jasmine.createSpy('toggle').and.resolveTo(),
            stop: jasmine.createSpy('stop'),
            isPlaying: () => false,
          },
        },
        { provide: FeedbackService, useValue: feedbackStub },
        { provide: ModalController, useValue: { create: jasmine.createSpy('create') } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AudioCreatePage);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture.detectChanges();
  });

  function botaoSalvar(): HTMLIonButtonElement {
    return fixture.debugElement.query(By.css('[data-testid="botao-salvar"]')).nativeElement;
  }

  it('começa com o botão de salvar desabilitado', () => {
    expect(component.podeSalvar()).toBeFalse();
    expect(botaoSalvar().disabled).toBeTrue();
  });

  it('continua desabilitado apenas com o nome preenchido', () => {
    component.nome.set('Meu áudio');
    fixture.detectChanges();
    expect(component.podeSalvar()).toBeFalse();
    expect(botaoSalvar().disabled).toBeTrue();
  });

  it('continua desabilitado apenas com o arquivo anexado', () => {
    component.anexo.set(buildAttached());
    fixture.detectChanges();
    expect(component.podeSalvar()).toBeFalse();
  });

  it('habilita o salvar com nome válido e arquivo anexado', () => {
    component.nome.set('Meu áudio');
    component.anexo.set(buildAttached());
    fixture.detectChanges();
    expect(component.podeSalvar()).toBeTrue();
    expect(botaoSalvar().disabled).toBeFalse();
  });

  it('valida nome composto apenas por espaços', () => {
    component.nome.set('    ');
    component.anexo.set(buildAttached());
    fixture.detectChanges();
    expect(component.podeSalvar()).toBeFalse();
    expect(component.erroNome()).toBe(MENSAGENS.nomeObrigatorio);
  });

  it('valida nome acima de 100 caracteres', () => {
    component.nome.set('a'.repeat(101));
    expect(component.erroNome()).toBe(MENSAGENS.nomeMuitoLongo);
  });

  it('preenche o nome com o nome original (sem extensão) ao anexar', () => {
    component.anexo.set(null);
    component['anexar'](buildAttached({ originalFileName: 'recado da vovó.mp3' }));
    expect(component.nome()).toBe('recado da vovó');
  });

  it('não sobrescreve um nome já digitado ao anexar', () => {
    component.nome.set('Nome escolhido');
    component['anexar'](buildAttached());
    expect(component.nome()).toBe('Nome escolhido');
  });

  it('salva e navega para os detalhes do novo áudio', async () => {
    component.nome.set('Recado');
    component.anexo.set(buildAttached());

    await component.salvar();

    expect(repositoryStub.saveAudio).toHaveBeenCalledWith({
      name: 'Recado',
      attached: jasmine.objectContaining({ tempRelativePath: 'incoming/temp.mp3' }),
    });
    expect(feedbackStub.success).toHaveBeenCalledWith(MENSAGENS.audioSalvo);
    expect(router.navigate).toHaveBeenCalledWith(['/audios', 'novo-id'], { replaceUrl: true });
  });

  it('impede salvamento duplicado por duplo toque', async () => {
    component.nome.set('Recado');
    component.anexo.set(buildAttached());

    const primeira = component.salvar();
    const segunda = component.salvar();
    await Promise.all([primeira, segunda]);

    expect(repositoryStub.saveAudio).toHaveBeenCalledTimes(1);
  });

  it('não salva sem arquivo e avisa o usuário', async () => {
    component.nome.set('Recado');
    await component.salvar();
    expect(repositoryStub.saveAudio).not.toHaveBeenCalled();
    expect(feedbackStub.error).toHaveBeenCalledWith(MENSAGENS.arquivoObrigatorio);
  });

  it('permite sair sem confirmação quando não há alterações', async () => {
    expect(await component.confirmarSaida()).toBeTrue();
    expect(feedbackStub.confirm).not.toHaveBeenCalled();
  });

  it('pede confirmação ao sair com alterações e apaga o temporário ao descartar', async () => {
    component.anexo.set(buildAttached());
    feedbackStub.confirm.and.resolveTo(true);

    expect(await component.confirmarSaida()).toBeTrue();
    expect(feedbackStub.confirm).toHaveBeenCalled();
    expect(repositoryStub.deleteTempFile).toHaveBeenCalledWith('incoming/temp.mp3');
    expect(component.anexo()).toBeNull();
  });

  it('permite continuar editando ao cancelar a saída', async () => {
    component.nome.set('Rascunho');
    feedbackStub.confirm.and.resolveTo(false);

    expect(await component.confirmarSaida()).toBeFalse();
    expect(component.nome()).toBe('Rascunho');
  });
});
