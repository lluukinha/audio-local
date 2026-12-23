import { inject, Injectable, InjectionToken, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';

import { AudioError } from '../errors/audio-error';
import { AudioItem } from '../models/audio-item.model';
import { TAXA_AMOSTRAGEM } from '../transcription/audio-segments';
import { PedidoDeTranscricao, RespostaDaTranscricao } from '../transcription/transcription-messages';
import { AudioRepositoryService } from './audio-repository.service';
import { FilesystemService } from './filesystem.service';

/** Áudio decodificado ocupa cerca de 4 MB por minuto; o limite protege a memória do aparelho. */
export const DURACAO_MAXIMA_MS = 60 * 60 * 1000;

export const CRIAR_WORKER_DE_TRANSCRICAO = new InjectionToken<() => Worker>(
  'CRIAR_WORKER_DE_TRANSCRICAO',
  {
    providedIn: 'root',
    factory: () => () =>
      new Worker(new URL('../transcription/transcription.worker', import.meta.url), {
        type: 'module',
      }),
  },
);

export interface TranscricaoEmAndamento {
  id: string;
  /** De 0 a 1; fica em 0 enquanto o áudio e o modelo são carregados. */
  fracao: number;
  texto: string;
}

/**
 * Transcreve um áudio por vez, no próprio aparelho, e grava o texto na
 * biblioteca. Continua mesmo que o usuário saia da tela de detalhes.
 */
@Injectable({ providedIn: 'root' })
export class TranscriptionService {
  private readonly fs = inject(FilesystemService);
  private readonly repository = inject(AudioRepositoryService);
  private readonly criarWorker = inject(CRIAR_WORKER_DE_TRANSCRICAO);

  private readonly andamentoSignal = signal<TranscricaoEmAndamento | null>(null);
  readonly andamento = this.andamentoSignal.asReadonly();

  private interromper: (() => void) | null = null;

  /** Retorna o item com a transcrição gravada, ou `null` se for cancelada. */
  async transcrever(item: AudioItem): Promise<AudioItem | null> {
    if (this.andamentoSignal()) {
      throw new AudioError('TRANSCRIPTION_BUSY');
    }
    if ((item.durationMs ?? 0) > DURACAO_MAXIMA_MS) {
      throw new AudioError('TRANSCRIPTION_TOO_LONG');
    }
    this.andamentoSignal.set({ id: item.id, fracao: 0, texto: '' });
    let cancelada = false;
    const cancelamento = new Promise<null>((resolve) => {
      this.interromper = () => {
        cancelada = true;
        resolve(null);
      };
    });
    let worker: Worker | null = null;
    try {
      const amostras = await Promise.race([this.lerAmostras(item), cancelamento]);
      if (amostras === null) {
        return null;
      }
      worker = this.criarWorker();
      const texto = await Promise.race([this.executar(worker, item.id, amostras), cancelamento]);
      if (texto === null || cancelada) {
        return null;
      }
      if (texto === '') {
        throw new AudioError('TRANSCRIPTION_EMPTY');
      }
      if (!this.repository.getById(item.id)) {
        return null;
      }
      return await this.repository.saveTranscription(item.id, texto);
    } catch (error) {
      throw error instanceof AudioError ? error : new AudioError('TRANSCRIPTION_FAILED', error);
    } finally {
      // Encerrar o worker devolve a memória do modelo ao aparelho.
      worker?.terminate();
      this.interromper = null;
      this.andamentoSignal.set(null);
    }
  }

  cancelar(): void {
    this.interromper?.();
  }

  private executar(worker: Worker, id: string, amostras: Float32Array): Promise<string> {
    return new Promise((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<RespostaDaTranscricao>) => {
        switch (data.tipo) {
          case 'progresso':
            if (this.repository.getById(id)) {
              this.andamentoSignal.set({ id, fracao: data.fracao, texto: data.texto });
            } else {
              // O áudio foi excluído enquanto era transcrito.
              this.cancelar();
            }
            break;
          case 'concluida':
            resolve(data.texto);
            break;
          case 'erro':
            reject(new Error(data.detalhe));
            break;
        }
      };
      worker.onerror = (evento) => reject(new Error(evento.message || 'Falha no worker'));
      const pedido: PedidoDeTranscricao = {
        amostras,
        arquivos: new URL('assets/transcricao/', document.baseURI).href,
      };
      worker.postMessage(pedido, [amostras.buffer]);
    });
  }

  /** Lê o arquivo e o converte para mono em 16 kHz, o formato que o Whisper espera. */
  private async lerAmostras(item: AudioItem): Promise<Float32Array> {
    if (!(await this.repository.fileExists(item))) {
      throw new AudioError('FILE_NOT_FOUND');
    }
    const bytes = await this.lerBytes(item);
    let audio: AudioBuffer;
    try {
      audio = await new OfflineAudioContext(1, 1, TAXA_AMOSTRAGEM).decodeAudioData(bytes);
    } catch (error) {
      throw new AudioError('UNSUPPORTED_FORMAT', error);
    }
    const mono = audio.getChannelData(0);
    for (let canal = 1; canal < audio.numberOfChannels; canal++) {
      const outro = audio.getChannelData(canal);
      for (let i = 0; i < mono.length; i++) {
        mono[i] += outro[i];
      }
    }
    if (audio.numberOfChannels > 1) {
      for (let i = 0; i < mono.length; i++) {
        mono[i] /= audio.numberOfChannels;
      }
    }
    return mono;
  }

  private async lerBytes(item: AudioItem): Promise<ArrayBuffer> {
    if (Capacitor.getPlatform() === 'web') {
      const binary = atob(await this.fs.readFileAsBase64(item.relativePath, 'data'));
      return Uint8Array.from(binary, (c) => c.charCodeAt(0)).buffer;
    }
    const uri = await this.repository.getFileUri(item);
    const resposta = await fetch(Capacitor.convertFileSrc(uri));
    return resposta.arrayBuffer();
  }
}
