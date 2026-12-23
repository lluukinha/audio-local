import type { PermissionState, PluginListenerHandle } from '@capacitor/core';

/**
 * Contrato do plugin Capacitor local "AudioLocalNative".
 * Implementações nativas em Kotlin (Android) e Swift (iOS); fallback web
 * apenas para desenvolvimento da interface no navegador.
 *
 * Todos os caminhos retornados são relativos ao diretório de CACHE privado
 * do aplicativo (equivalente a Directory.Cache do @capacitor/filesystem).
 */

export interface TempAudioFile {
  /** Caminho relativo ao cache privado, ex.: "incoming/uuid.mp3". */
  relativePath: string;
  originalFileName: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  durationMs: number | null;
}

export type PendingImportStatus = 'none' | 'ready' | 'multiple-files' | 'invalid';

export interface PendingImportResult {
  status: PendingImportStatus;
  importId?: string;
  file?: TempAudioFile;
}

export interface PickAudioResult {
  status: 'picked' | 'canceled';
  file?: TempAudioFile;
}

export interface RecordingResult {
  /** Caminho relativo ao cache privado, ex.: "recordings/uuid.m4a". */
  relativePath: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  durationMs: number;
}

export interface TrimAudioOptions {
  relativePath: string;
  /** "data" para áudios da biblioteca; "cache" para temporários. */
  directory: 'data' | 'cache';
  /** Milissegundos inteiros. */
  startMs: number;
  endMs: number;
}

export interface SaveCopyOptions {
  /** Caminho relativo ao diretório de dados privado (Directory.Data). */
  relativePath: string;
  suggestedName: string;
  mimeType: string;
}

export interface SaveCopyResult {
  status: 'saved' | 'canceled';
}

export interface FreeDiskSpaceResult {
  freeBytes: number;
}

export interface MicrophonePermissionStatus {
  microphone: PermissionState;
}

export interface AudioLocalNativePlugin {
  /** Consulta importação pendente vinda de compartilhamento externo. */
  getPendingImport(): Promise<PendingImportResult>;
  /** Marca a importação como processada, evitando processamento duplicado. */
  consumePendingImport(options: { importId: string }): Promise<void>;

  /** Abre o seletor nativo de arquivos, restrito a áudio, e copia o item para o cache. */
  pickAudioFile(): Promise<PickAudioResult>;

  startRecording(): Promise<void>;
  stopRecording(): Promise<RecordingResult>;
  discardRecording(): Promise<void>;

  /** Grava o trecho em um novo arquivo no cache; a origem não é alterada. */
  trimAudio(options: TrimAudioOptions): Promise<RecordingResult>;

  /** Exporta uma cópia via seletor de destino do sistema (SAF / UIDocumentPicker). */
  saveCopy(options: SaveCopyOptions): Promise<SaveCopyResult>;

  getFreeDiskSpace(): Promise<FreeDiskSpaceResult>;
  openAppSettings(): Promise<void>;

  checkPermissions(): Promise<MicrophonePermissionStatus>;
  requestPermissions(): Promise<MicrophonePermissionStatus>;

  /** Disparado quando um novo compartilhamento chega com o app aberto. */
  addListener(
    eventName: 'pendingImport',
    listenerFunc: (data: { importId: string }) => void,
  ): Promise<PluginListenerHandle>;
  /** Disparado quando o sistema interrompe uma gravação em andamento. */
  addListener(
    eventName: 'recordingInterrupted',
    listenerFunc: (data: RecordingResult) => void,
  ): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}
