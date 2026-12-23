import { inject, Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';

import { AudioError } from '../errors/audio-error';
import { MENSAGENS } from '../i18n/mensagens';
import { AppDirectory, FilesystemService } from './filesystem.service';

export interface PlaybackSource {
  /** Identificador lógico (id do áudio salvo ou chave de prévia). */
  key: string;
  relativePath: string;
  directory: AppDirectory;
  mimeType: string;
  /** Quando informado, toca só este trecho. */
  trecho?: { startMs: number; endMs: number };
}

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused';

export interface PlayerState {
  status: PlayerStatus;
  key: string | null;
  positionMs: number;
  durationMs: number | null;
}

const IDLE_STATE: PlayerState = { status: 'idle', key: null, positionMs: 0, durationMs: null };

/**
 * Camada única de reprodução: garante no máximo um áudio tocando por vez,
 * expõe o estado como signal e libera recursos ao trocar de fonte ou de tela.
 */
@Injectable({ providedIn: 'root' })
export class AudioPlayerService {
  private readonly fs = inject(FilesystemService);

  private audio: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private fimDoTrecho: ReturnType<typeof setInterval> | undefined;
  private currentSource: PlaybackSource | null = null;

  private readonly stateSignal = signal<PlayerState>(IDLE_STATE);
  readonly state = this.stateSignal.asReadonly();

  /** Texto para leitores de tela anunciando mudanças de reprodução. */
  private readonly announcementSignal = signal('');
  readonly announcement = this.announcementSignal.asReadonly();

  /** Alterna entre reproduzir e pausar a fonte informada. */
  async toggle(source: PlaybackSource): Promise<void> {
    const current = this.stateSignal();
    if (current.key === source.key && this.audio) {
      if (current.status === 'playing') {
        this.pause();
        return;
      }
      if (current.status === 'paused') {
        await this.resume();
        return;
      }
      if (current.status === 'loading') {
        return;
      }
    }
    await this.play(source);
  }

  isPlaying(key: string): boolean {
    const current = this.stateSignal();
    return current.key === key && current.status === 'playing';
  }

  isActive(key: string): boolean {
    const current = this.stateSignal();
    return current.key === key && current.status !== 'idle';
  }

  pause(): void {
    if (this.audio && this.stateSignal().status === 'playing') {
      this.audio.pause();
      this.stateSignal.update((s) => ({ ...s, status: 'paused' }));
      this.announcementSignal.set(MENSAGENS.reproducaoPausada);
    }
  }

  /** Para a reprodução e libera todos os recursos de mídia. */
  stop(): void {
    clearInterval(this.fimDoTrecho);
    const audio = this.audio;
    this.audio = null;
    this.currentSource = null;
    if (audio) {
      audio.onended = null;
      audio.ontimeupdate = null;
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.stateSignal.set(IDLE_STATE);
  }

  private async resume(): Promise<void> {
    if (!this.audio) {
      return;
    }
    try {
      await this.audio.play();
      this.stateSignal.update((s) => ({ ...s, status: 'playing' }));
      this.announcementSignal.set(MENSAGENS.reproducaoRetomada);
    } catch (error) {
      this.stop();
      throw new AudioError('PLAYBACK_FAILED', error);
    }
  }

  private async play(source: PlaybackSource): Promise<void> {
    this.stop();
    this.stateSignal.set({ status: 'loading', key: source.key, positionMs: source.trecho?.startMs ?? 0, durationMs: null });

    const exists = await this.fs.exists(source.relativePath, source.directory);
    if (!exists) {
      this.stateSignal.set(IDLE_STATE);
      throw new AudioError('FILE_NOT_FOUND');
    }

    let src: string;
    try {
      src = await this.resolveSrc(source);
    } catch (error) {
      this.stateSignal.set(IDLE_STATE);
      throw new AudioError('PLAYBACK_FAILED', error);
    }

    const audio = new Audio();
    this.audio = audio;
    this.currentSource = source;
    audio.preload = 'auto';

    audio.onloadedmetadata = () => {
      if (this.audio !== audio) {
        return;
      }
      const durationMs =
        Number.isFinite(audio.duration) && audio.duration > 0 ? Math.round(audio.duration * 1000) : null;
      this.stateSignal.update((s) => ({ ...s, durationMs }));
    };
    audio.ontimeupdate = () => {
      if (this.audio !== audio) {
        return;
      }
      this.stateSignal.update((s) => ({ ...s, positionMs: Math.round(audio.currentTime * 1000) }));
    };
    const terminar = (): void => {
      if (this.audio !== audio) {
        return;
      }
      // Ao terminar, volta ao início e libera os recursos.
      this.stop();
      this.announcementSignal.set(MENSAGENS.reproducaoConcluida);
    };

    audio.onended = terminar;

    audio.src = src;
    if (source.trecho) {
      const { startMs, endMs } = source.trecho;
      audio.currentTime = startMs / 1000;
      // O evento timeupdate é espaçado demais para parar no ponto certo.
      this.fimDoTrecho = setInterval(() => {
        const positionMs = Math.round(audio.currentTime * 1000);
        if (positionMs >= endMs) {
          terminar();
        } else if (this.audio === audio) {
          this.stateSignal.update((s) => ({ ...s, positionMs }));
        }
      }, 30);
    }

    try {
      await audio.play();
    } catch (error) {
      this.stop();
      throw new AudioError(this.isUnsupportedError(error) ? 'PLAYBACK_UNSUPPORTED' : 'PLAYBACK_FAILED', error);
    }

    if (this.audio === audio) {
      this.stateSignal.update((s) => ({ ...s, status: 'playing' }));
      this.announcementSignal.set(MENSAGENS.reproducaoIniciada);
    }
  }

  private async resolveSrc(source: PlaybackSource): Promise<string> {
    if (Capacitor.getPlatform() === 'web') {
      const base64 = await this.fs.readFileAsBase64(source.relativePath, source.directory);
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: source.mimeType });
      this.objectUrl = URL.createObjectURL(blob);
      return this.objectUrl;
    }
    const uri = await this.fs.getUri(source.relativePath, source.directory);
    return Capacitor.convertFileSrc(uri);
  }

  private isUnsupportedError(error: unknown): boolean {
    if (error instanceof DOMException) {
      return error.name === 'NotSupportedError';
    }
    const mediaError = this.audio?.error ?? null;
    return mediaError !== null && mediaError.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED;
  }
}
