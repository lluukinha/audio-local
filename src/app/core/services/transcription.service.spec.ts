import { TestBed } from '@angular/core/testing';

import { AudioError } from '../errors/audio-error';
import { MENSAGENS } from '../i18n/mensagens';
import { AudioItem } from '../models/audio-item.model';
import { PedidoDeTranscricao, RespostaDaTranscricao } from '../transcription/transcription-messages';
import { AudioRepositoryService } from './audio-repository.service';
import { FilesystemService } from './filesystem.service';
import {
  CRIAR_WORKER_DE_TRANSCRICAO,
  DURACAO_MAXIMA_MS,
  TranscriptionService,
} from './transcription.service';

const ITEM: AudioItem = {
  id: 'a1',
  name: 'Recado',
  originalFileName: 'recado.wav',
  storedFileName: 'a1.wav',
  relativePath: 'audio-library/files/a1.wav',
  mimeType: 'audio/wav',
  extension: 'wav',
  sizeBytes: 100,
  durationMs: 1000,
  addedAt: '2026-07-18T12:00:00.000Z',
  source: 'file-picker',
};

/** WAV PCM estéreo de 1 s a 8 kHz: esquerda em 0,5 e direita em 0. */
function wavEmBase64(): string {
  const quadros = 8000;
  const dados = new DataView(new ArrayBuffer(44 + quadros * 4));
  const texto = (posicao: number, valor: string) =>
    [...valor].forEach((c, i) => dados.setUint8(posicao + i, c.charCodeAt(0)));
  texto(0, 'RIFF');
  dados.setUint32(4, 36 + quadros * 4, true);
  texto(8, 'WAVEfmt ');
  dados.setUint32(16, 16, true);
  dados.setUint16(20, 1, true);
  dados.setUint16(22, 2, true);
  dados.setUint32(24, 8000, true);
  dados.setUint32(28, 32000, true);
  dados.setUint16(32, 4, true);
  dados.setUint16(34, 16, true);
  texto(36, 'data');
  dados.setUint32(40, quadros * 4, true);
  for (let i = 0; i < quadros; i++) {
    dados.setInt16(44 + i * 4, 16384, true);
  }
  return btoa(String.fromCharCode(...new Uint8Array(dados.buffer).subarray(0, 44)) +
    Array.from(new Uint8Array(dados.buffer).subarray(44), (b) => String.fromCharCode(b)).join(''));
}

class FakeWorker {
  onmessage: ((evento: MessageEvent<RespostaDaTranscricao>) => void) | null = null;
  onerror: ((evento: ErrorEvent) => void) | null = null;
  readonly terminate = jasmine.createSpy('terminate');
  pedido!: PedidoDeTranscricao;
  private avisar!: () => void;
  readonly iniciado = new Promise<void>((resolve) => (this.avisar = resolve));

  postMessage(pedido: PedidoDeTranscricao): void {
    this.pedido = pedido;
    this.avisar();
  }

  responder(data: RespostaDaTranscricao): void {
    this.onmessage?.({ data } as MessageEvent<RespostaDaTranscricao>);
  }
}

describe('TranscriptionService', () => {
  let service: TranscriptionService;
  let worker: FakeWorker;
  let existente: AudioItem | undefined;
  let salvar: jasmine.Spy;
  let ler: jasmine.Spy;

  beforeEach(() => {
    worker = new FakeWorker();
    existente = ITEM;
    salvar = jasmine
      .createSpy('saveTranscription')
      .and.callFake((_id: string, transcription: string) =>
        Promise.resolve({ ...ITEM, transcription }),
      );
    ler = jasmine.createSpy('readFileAsBase64').and.resolveTo(wavEmBase64());
    TestBed.configureTestingModule({
      providers: [
        { provide: CRIAR_WORKER_DE_TRANSCRICAO, useValue: () => worker },
        { provide: FilesystemService, useValue: { readFileAsBase64: ler } },
        {
          provide: AudioRepositoryService,
          useValue: {
            fileExists: () => Promise.resolve(existente !== undefined),
            getById: () => existente,
            saveTranscription: salvar,
          },
        },
      ],
    });
    service = TestBed.inject(TranscriptionService);
  });

  it('envia o áudio em mono a 16 kHz, mostra o progresso e grava o texto', async () => {
    const resultado = service.transcrever(ITEM);
    expect(service.andamento()).toEqual({ id: 'a1', fracao: 0, texto: '' });
    await worker.iniciado;

    expect(worker.pedido.amostras.length).toBe(16000);
    expect(worker.pedido.amostras[8000]).toBeCloseTo(0.25, 2);
    expect(worker.pedido.arquivos).toMatch(/^http.*\/assets\/transcricao\/$/);

    worker.responder({ tipo: 'progresso', fracao: 0.5, texto: 'Oi' });
    expect(service.andamento()).toEqual({ id: 'a1', fracao: 0.5, texto: 'Oi' });
    worker.responder({ tipo: 'concluida', texto: 'Oi, vó.' });

    expect((await resultado)?.transcription).toBe('Oi, vó.');
    expect(salvar).toHaveBeenCalledOnceWith('a1', 'Oi, vó.');
    expect(worker.terminate).toHaveBeenCalled();
    expect(service.andamento()).toBeNull();
  });

  it('cancela sem gravar nada e libera o worker', async () => {
    const resultado = service.transcrever(ITEM);
    await worker.iniciado;
    service.cancelar();

    expect(await resultado).toBeNull();
    expect(salvar).not.toHaveBeenCalled();
    expect(worker.terminate).toHaveBeenCalled();
    expect(service.andamento()).toBeNull();
  });

  it('para sozinho quando o áudio é excluído no meio', async () => {
    const resultado = service.transcrever(ITEM);
    await worker.iniciado;
    existente = undefined;
    worker.responder({ tipo: 'progresso', fracao: 0.5, texto: 'Oi' });

    expect(await resultado).toBeNull();
    expect(salvar).not.toHaveBeenCalled();
  });

  it('transcreve um áudio por vez', async () => {
    const primeira = service.transcrever(ITEM);
    await expectAsync(service.transcrever({ ...ITEM, id: 'a2' })).toBeRejectedWithError(
      AudioError,
      MENSAGENS.transcricaoOcupada,
    );
    await worker.iniciado;
    service.cancelar();
    await primeira;
  });

  it('avisa quando não há fala, sem apagar uma transcrição anterior', async () => {
    const resultado = service.transcrever(ITEM);
    await worker.iniciado;
    worker.responder({ tipo: 'concluida', texto: '' });

    await expectAsync(resultado).toBeRejectedWithError(AudioError, MENSAGENS.transcricaoVazia);
    expect(salvar).not.toHaveBeenCalled();
  });

  it('traduz falhas do worker, do arquivo e do formato', async () => {
    const falha = service.transcrever(ITEM);
    await worker.iniciado;
    worker.responder({ tipo: 'erro', detalhe: 'modelo ausente' });
    await expectAsync(falha).toBeRejectedWithError(AudioError, MENSAGENS.transcreverFalhou);

    ler.and.resolveTo(btoa('isto não é áudio'));
    await expectAsync(service.transcrever(ITEM)).toBeRejectedWithError(
      AudioError,
      MENSAGENS.formatoNaoSuportado,
    );

    existente = undefined;
    await expectAsync(service.transcrever(ITEM)).toBeRejectedWithError(
      AudioError,
      MENSAGENS.arquivoOriginalNaoEncontrado,
    );
    expect(service.andamento()).toBeNull();
  });

  it('recusa áudios longos demais antes de abri-los', async () => {
    await expectAsync(
      service.transcrever({ ...ITEM, durationMs: DURACAO_MAXIMA_MS + 1 }),
    ).toBeRejectedWithError(AudioError, MENSAGENS.transcricaoLonga);
    expect(ler).not.toHaveBeenCalled();
  });
});
