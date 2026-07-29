import { inject, Injectable, signal } from '@angular/core';

import { AudioError } from '../errors/audio-error';
import { AUDIO_LOCAL_NATIVE } from '../native/audio-local-native';
import type { RecordingResult } from '../native/audio-local-native.definitions';

export type RecorderStatus = 'idle' | 'requesting' | 'recording' | 'processing';

/**
 * Controla a gravação pelo microfone via plugin nativo. Garante uma única
 * gravação por vez, expõe o tempo decorrido e trata interrupções do sistema
 * (chamadas, perda de foco) finalizando a gravação com o trecho parcial.
 */
@Injectable({ providedIn: 'root' })
export class AudioRecorderService {
  private readonly native = inject(AUDIO_LOCAL_NATIVE);

  private readonly statusSignal = signal<RecorderStatus>('idle');
  private readonly elapsedSignal = signal(0);
  /** Resultado de uma gravação finalizada automaticamente pelo sistema. */
  private readonly autoStoppedSignal = signal<RecordingResult | null>(null);

  readonly status = this.statusSignal.asReadonly();
  readonly elapsedMs = this.elapsedSignal.asReadonly();
  readonly autoStopped = this.autoStoppedSignal.asReadonly();

  private timerId: ReturnType<typeof setInterval> | null = null;
  private startedAt = 0;
  private listenerRegistered = false;

  async start(): Promise<void> {
    if (this.statusSignal() !== 'idle') {
      throw new AudioError('ALREADY_RECORDING');
    }
    this.registerInterruptionListener();
    this.statusSignal.set('requesting');
    try {
      const granted = await this.ensureMicrophonePermission();
      if (!granted) {
        throw new AudioError('MIC_PERMISSION_DENIED');
      }
      await this.native.startRecording();
    } catch (error) {
      this.statusSignal.set('idle');
      if (error instanceof AudioError) {
        throw error;
      }
      throw new AudioError(
        this.isPermissionError(error) ? 'MIC_PERMISSION_DENIED' : 'RECORDING_FAILED',
        error,
      );
    }
    this.startedAt = Date.now();
    this.elapsedSignal.set(0);
    this.timerId = setInterval(() => {
      this.elapsedSignal.set(Date.now() - this.startedAt);
    }, 250);
    this.statusSignal.set('recording');
  }

  async stop(): Promise<RecordingResult> {
    if (this.statusSignal() !== 'recording') {
      throw new AudioError('RECORDING_FAILED', 'Nenhuma gravação em andamento');
    }
    this.clearTimer();
    this.statusSignal.set('processing');
    try {
      const result = await this.native.stopRecording();
      if (result.sizeBytes <= 0) {
        throw new AudioError('RECORDING_FAILED', 'Gravação vazia');
      }
      return result;
    } catch (error) {
      if (error instanceof AudioError) {
        throw error;
      }
      throw new AudioError(this.isNoSpaceError(error) ? 'NO_SPACE' : 'RECORDING_FAILED', error);
    } finally {
      this.statusSignal.set('idle');
      this.elapsedSignal.set(0);
    }
  }

  async discard(): Promise<void> {
    this.clearTimer();
    this.statusSignal.set('idle');
    this.elapsedSignal.set(0);
    try {
      await this.native.discardRecording();
    } catch {
      // Nada a descartar.
    }
  }

  /** Chamado quando o app perde o foco: encerra a gravação preservando o trecho. */
  async handleAppBackground(): Promise<void> {
    if (this.statusSignal() !== 'recording') {
      return;
    }
    try {
      const result = await this.stop();
      this.autoStoppedSignal.set(result);
    } catch {
      await this.discard();
    }
  }

  /** Consome o resultado de uma gravação interrompida pelo sistema. */
  consumeAutoStopped(): RecordingResult | null {
    const result = this.autoStoppedSignal();
    this.autoStoppedSignal.set(null);
    return result;
  }

  async openAppSettings(): Promise<void> {
    try {
      await this.native.openAppSettings();
    } catch {
      // Indisponível na web.
    }
  }

  private registerInterruptionListener(): void {
    if (this.listenerRegistered) {
      return;
    }
    this.listenerRegistered = true;
    void this.native.addListener('recordingInterrupted', (result) => {
      this.clearTimer();
      this.statusSignal.set('idle');
      this.elapsedSignal.set(0);
      if (result && result.sizeBytes > 0) {
        this.autoStoppedSignal.set(result);
      }
    });
  }

  private async ensureMicrophonePermission(): Promise<boolean> {
    const current = await this.native.checkPermissions();
    if (current.microphone === 'granted') {
      return true;
    }
    const requested = await this.native.requestPermissions();
    return requested.microphone === 'granted';
  }

  private isPermissionError(error: unknown): boolean {
    if (error instanceof DOMException) {
      return error.name === 'NotAllowedError' || error.name === 'SecurityError';
    }
    const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
    return message.includes('permission') || message.includes('permissão');
  }

  private isNoSpaceError(error: unknown): boolean {
    const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
    return message.includes('enospc') || message.includes('no space') || message.includes('espaço');
  }

  private clearTimer(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}
