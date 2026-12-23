import { WebPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';

import {
  isAudioExtension,
  isAudioMimeType,
  mimeTypeForExtension,
  resolveAudioExtension,
} from '../../shared/utils/file-name.utils';
import { createUuid } from '../../shared/utils/uuid.util';
import { encodeWav } from '../../shared/utils/wav.util';
import type {
  AudioLocalNativePlugin,
  FreeDiskSpaceResult,
  MicrophonePermissionStatus,
  PendingImportResult,
  PickAudioResult,
  RecordingResult,
  SaveCopyOptions,
  SaveCopyResult,
  TempAudioFile,
  TrimAudioOptions,
} from './audio-local-native.definitions';

interface ActiveRecording {
  recorder: MediaRecorder;
  stream: MediaStream;
  chunks: Blob[];
  startedAt: number;
  mimeType: string;
  extension: string;
}

/**
 * Implementação web do plugin, usada apenas para desenvolver e demonstrar a
 * interface no navegador. Nas plataformas nativas valem as implementações
 * em Kotlin e Swift.
 */
export class AudioLocalNativeWeb extends WebPlugin implements AudioLocalNativePlugin {
  private recording: ActiveRecording | null = null;

  async getPendingImport(): Promise<PendingImportResult> {
    return { status: 'none' };
  }

  async consumePendingImport(_options: { importId: string }): Promise<void> {
    return Promise.resolve();
  }

  async pickAudioFile(): Promise<PickAudioResult> {
    const file = await this.openFileDialog();
    if (!file) {
      return { status: 'canceled' };
    }
    const mimeType = file.type || mimeTypeForExtension(file.name.split('.').pop() ?? '');
    const extension = resolveAudioExtension(file.name, mimeType);
    if (!extension || (!isAudioMimeType(mimeType) && !isAudioExtension(extension))) {
      throw this.unavailable('invalid-audio');
    }
    const relativePath = `incoming/${createUuid()}.${extension}`;
    await this.writeBlobToCache(relativePath, file);
    const durationMs = await this.probeDurationMs(file);
    const temp: TempAudioFile = {
      relativePath,
      originalFileName: file.name,
      mimeType: isAudioMimeType(mimeType) ? mimeType : mimeTypeForExtension(extension),
      extension,
      sizeBytes: file.size,
      durationMs,
    };
    return { status: 'picked', file: temp };
  }

  async startRecording(): Promise<void> {
    if (this.recording) {
      throw this.unavailable('already-recording');
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = this.pickRecorderMimeType();
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunks.push(event.data);
      }
    };
    recorder.start(1000);
    this.recording = {
      recorder,
      stream,
      chunks,
      startedAt: Date.now(),
      mimeType: mimeType || 'audio/webm',
      extension: mimeType && mimeType.includes('mp4') ? 'm4a' : 'webm',
    };
  }

  async stopRecording(): Promise<RecordingResult> {
    const active = this.recording;
    if (!active) {
      throw this.unavailable('not-recording');
    }
    this.recording = null;
    await new Promise<void>((resolve) => {
      active.recorder.onstop = () => resolve();
      if (active.recorder.state === 'inactive') {
        resolve();
      } else {
        active.recorder.stop();
      }
    });
    active.stream.getTracks().forEach((track) => track.stop());
    const blob = new Blob(active.chunks, { type: active.mimeType });
    if (blob.size === 0) {
      throw this.unavailable('empty-recording');
    }
    const relativePath = `recordings/${createUuid()}.${active.extension}`;
    await this.writeBlobToCache(relativePath, blob);
    return {
      relativePath,
      mimeType: active.mimeType,
      extension: active.extension,
      sizeBytes: blob.size,
      durationMs: Date.now() - active.startedAt,
    };
  }

  async discardRecording(): Promise<void> {
    const active = this.recording;
    if (!active) {
      return;
    }
    this.recording = null;
    try {
      if (active.recorder.state !== 'inactive') {
        active.recorder.stop();
      }
    } finally {
      active.stream.getTracks().forEach((track) => track.stop());
    }
  }

  async trimAudio(options: TrimAudioOptions): Promise<RecordingResult> {
    const read = await Filesystem.readFile({
      path: options.relativePath,
      directory: options.directory === 'data' ? Directory.Data : Directory.Cache,
    });
    const blob = read.data instanceof Blob ? read.data : this.base64ToBlob(read.data, '');
    const audio = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await blob.arrayBuffer());
    const start = Math.floor((options.startMs / 1000) * audio.sampleRate);
    const end = Math.min(audio.length, Math.ceil((options.endMs / 1000) * audio.sampleRate));
    const channels = Array.from({ length: audio.numberOfChannels }, (_, i) =>
      audio.getChannelData(i).subarray(start, end),
    );
    const wav = encodeWav(channels, audio.sampleRate);
    const relativePath = `incoming/${createUuid()}.wav`;
    await this.writeBlobToCache(relativePath, wav);
    return {
      relativePath,
      mimeType: 'audio/wav',
      extension: 'wav',
      sizeBytes: wav.size,
      durationMs: Math.round(((end - start) / audio.sampleRate) * 1000),
    };
  }

  async saveCopy(options: SaveCopyOptions): Promise<SaveCopyResult> {
    const read = await Filesystem.readFile({
      path: options.relativePath,
      directory: Directory.Data,
    });
    const blob =
      read.data instanceof Blob
        ? read.data
        : this.base64ToBlob(read.data, options.mimeType);
    const url = URL.createObjectURL(blob);
    try {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = options.suggestedName;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
    return { status: 'saved' };
  }

  async getFreeDiskSpace(): Promise<FreeDiskSpaceResult> {
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      const estimate = await navigator.storage.estimate();
      const quota = estimate.quota ?? 0;
      const usage = estimate.usage ?? 0;
      if (quota > 0) {
        return { freeBytes: Math.max(0, quota - usage) };
      }
    }
    return { freeBytes: Number.MAX_SAFE_INTEGER };
  }

  async openAppSettings(): Promise<void> {
    throw this.unavailable('Não há configurações de aplicativo no navegador.');
  }

  async checkPermissions(): Promise<MicrophonePermissionStatus> {
    try {
      const status = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      });
      return { microphone: status.state === 'granted' ? 'granted' : status.state === 'denied' ? 'denied' : 'prompt' };
    } catch {
      return { microphone: 'prompt' };
    }
  }

  async requestPermissions(): Promise<MicrophonePermissionStatus> {
    return this.checkPermissions();
  }

  private pickRecorderMimeType(): string {
    const candidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
      return '';
    }
    return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
  }

  private openFileDialog(): Promise<File | null> {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'audio/*';
      input.style.display = 'none';
      document.body.appendChild(input);
      const finish = (file: File | null): void => {
        input.remove();
        resolve(file);
      };
      input.addEventListener('change', () => finish(input.files && input.files.length > 0 ? input.files[0] : null), {
        once: true,
      });
      input.addEventListener('cancel', () => finish(null), { once: true });
      input.click();
    });
  }

  private async writeBlobToCache(relativePath: string, blob: Blob): Promise<void> {
    const base64 = await this.blobToBase64(blob);
    await Filesystem.writeFile({
      path: relativePath,
      data: base64,
      directory: Directory.Cache,
      recursive: true,
    });
  }

  private blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => {
        const dataUrl = String(reader.result);
        resolve(dataUrl.slice(dataUrl.indexOf(',') + 1));
      };
      reader.readAsDataURL(blob);
    });
  }

  private base64ToBlob(base64: string, mimeType: string): Blob {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }

  private probeDurationMs(blob: Blob): Promise<number | null> {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const audio = new Audio();
      const cleanup = (value: number | null): void => {
        audio.src = '';
        URL.revokeObjectURL(url);
        resolve(value);
      };
      const timeout = setTimeout(() => cleanup(null), 5000);
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => {
        clearTimeout(timeout);
        const seconds = audio.duration;
        cleanup(Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) : null);
      };
      audio.onerror = () => {
        clearTimeout(timeout);
        cleanup(null);
      };
      audio.src = url;
    });
  }
}
