import type { PluginListenerHandle } from '@capacitor/core';

import type {
  AudioLocalNativePlugin,
  PendingImportResult,
} from '../core/native/audio-local-native.definitions';

const noopHandle: PluginListenerHandle = { remove: () => Promise.resolve() };

/** Plugin nativo falso para testes; sobrescreva os métodos relevantes. */
export function createFakeNativePlugin(
  overrides: Partial<AudioLocalNativePlugin> = {},
): AudioLocalNativePlugin {
  const base: AudioLocalNativePlugin = {
    getPendingImport: () => Promise.resolve<PendingImportResult>({ status: 'none' }),
    consumePendingImport: () => Promise.resolve(),
    pickAudioFile: () => Promise.resolve({ status: 'canceled' as const }),
    startRecording: () => Promise.resolve(),
    stopRecording: () =>
      Promise.resolve({
        relativePath: 'recordings/fake.m4a',
        mimeType: 'audio/mp4',
        extension: 'm4a',
        sizeBytes: 10,
        durationMs: 1000,
      }),
    discardRecording: () => Promise.resolve(),
    trimAudio: ({ startMs, endMs }) =>
      Promise.resolve({
        relativePath: 'incoming/trecho.m4a',
        mimeType: 'audio/mp4',
        extension: 'm4a',
        sizeBytes: 10,
        durationMs: endMs - startMs,
      }),
    saveCopy: () => Promise.resolve({ status: 'saved' as const }),
    getFreeDiskSpace: () => Promise.resolve({ freeBytes: Number.MAX_SAFE_INTEGER }),
    openAppSettings: () => Promise.resolve(),
    checkPermissions: () => Promise.resolve({ microphone: 'granted' as const }),
    requestPermissions: () => Promise.resolve({ microphone: 'granted' as const }),
    addListener: () => Promise.resolve(noopHandle),
    removeAllListeners: () => Promise.resolve(),
  };
  return { ...base, ...overrides };
}
