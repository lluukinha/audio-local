import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { MENSAGENS } from '../i18n/mensagens';
import { AUDIO_LOCAL_NATIVE } from '../native/audio-local-native';
import type {
  PendingImportResult,
  TempAudioFile,
} from '../native/audio-local-native.definitions';
import { FakeFilesystemService } from '../../testing/fake-filesystem.service';
import { createFakeNativePlugin } from '../../testing/fake-native-plugin';
import { FeedbackService } from './feedback.service';
import { FilesystemService } from './filesystem.service';
import { IncomingShareService } from './incoming-share.service';

function buildTempFile(overrides: Partial<TempAudioFile> = {}): TempAudioFile {
  return {
    relativePath: 'incoming/recebido.mp3',
    originalFileName: 'mensagem do whatsapp.mp3',
    mimeType: 'audio/mpeg',
    extension: 'mp3',
    sizeBytes: 2048,
    durationMs: 4000,
    ...overrides,
  };
}

describe('IncomingShareService', () => {
  let service: IncomingShareService;
  let router: Router;
  let fakeFs: FakeFilesystemService;
  let feedback: { error: jasmine.Spy; info: jasmine.Spy; success: jasmine.Spy };
  let pendingQueue: PendingImportResult[];
  let getPendingSpy: jasmine.Spy;
  let consumeSpy: jasmine.Spy;

  function setup(): void {
    getPendingSpy = jasmine
      .createSpy('getPendingImport')
      .and.callFake(() =>
        Promise.resolve(pendingQueue.length > 0 ? pendingQueue[0] : { status: 'none' as const }),
      );
    consumeSpy = jasmine.createSpy('consumePendingImport').and.callFake(() => {
      pendingQueue.shift();
      return Promise.resolve();
    });
    feedback = {
      error: jasmine.createSpy('error').and.resolveTo(),
      info: jasmine.createSpy('info').and.resolveTo(),
      success: jasmine.createSpy('success').and.resolveTo(),
    };
    fakeFs = new FakeFilesystemService();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: FilesystemService, useValue: fakeFs },
        { provide: FeedbackService, useValue: feedback },
        {
          provide: AUDIO_LOCAL_NATIVE,
          useValue: createFakeNativePlugin({
            getPendingImport: getPendingSpy,
            consumePendingImport: consumeSpy,
          }),
        },
      ],
    });
    service = TestBed.inject(IncomingShareService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
  }

  beforeEach(() => {
    pendingQueue = [];
    setup();
  });

  it('normaliza a importação recebida e navega para /audios/novo', async () => {
    pendingQueue.push({ status: 'ready', importId: 'imp-1', file: buildTempFile() });

    const attached = await service.initialize();

    expect(attached).not.toBeNull();
    expect(attached?.source).toBe('external-share');
    expect(attached?.extension).toBe('mp3');
    expect(attached?.originalFileName).toBe('mensagem do whatsapp.mp3');
    expect(service.pending()).toEqual(attached);
    expect(consumeSpy).toHaveBeenCalledWith({ importId: 'imp-1' });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/audios/novo');
  });

  it('não processa o mesmo importId duas vezes', async () => {
    const evento: PendingImportResult = { status: 'ready', importId: 'imp-dup', file: buildTempFile() };
    pendingQueue.push(evento);

    await service.initialize();
    // Simula o mesmo manifesto ainda visível em uma nova verificação.
    pendingQueue.push(evento);
    await service.checkOnResume();

    expect(consumeSpy).toHaveBeenCalledTimes(1);
    expect((router.navigateByUrl as jasmine.Spy).calls.count()).toBe(1);
  });

  it('avisa quando vários arquivos são compartilhados de uma vez', async () => {
    pendingQueue.push({ status: 'multiple-files', importId: 'imp-multi' });

    const attached = await service.initialize();

    expect(attached).toBeNull();
    expect(feedback.error).toHaveBeenCalledWith(MENSAGENS.apenasUmAudio);
    expect(service.pending()).toBeNull();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('rejeita conteúdo que não é áudio e remove o temporário', async () => {
    const arquivo = buildTempFile({
      originalFileName: 'documento.pdf',
      mimeType: 'application/pdf',
      extension: 'pdf',
    });
    fakeFs.seed('cache', arquivo.relativePath, 'x');
    pendingQueue.push({ status: 'ready', importId: 'imp-pdf', file: arquivo });

    const attached = await service.initialize();

    expect(attached).toBeNull();
    expect(feedback.error).toHaveBeenCalledWith(MENSAGENS.arquivoInvalido);
    expect(fakeFs.has('cache', arquivo.relativePath)).toBeFalse();
  });

  it('rejeita caminhos com path traversal vindos do nativo', async () => {
    pendingQueue.push({
      status: 'ready',
      importId: 'imp-mal',
      file: buildTempFile({ relativePath: '../fora-do-sandbox.mp3' }),
    });

    const attached = await service.initialize();
    expect(attached).toBeNull();
    expect(feedback.error).toHaveBeenCalledWith(MENSAGENS.arquivoInvalido);
  });

  it('a tela de cadastro consome o anexo pendente uma única vez', async () => {
    pendingQueue.push({ status: 'ready', importId: 'imp-2', file: buildTempFile() });
    await service.initialize();

    const primeiro = service.consumePending();
    expect(primeiro).not.toBeNull();
    expect(service.consumePending()).toBeNull();
  });
});
