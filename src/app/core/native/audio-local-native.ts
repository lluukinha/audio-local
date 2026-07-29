import { InjectionToken } from '@angular/core';
import { registerPlugin } from '@capacitor/core';

import type { AudioLocalNativePlugin } from './audio-local-native.definitions';

export const AudioLocalNative = registerPlugin<AudioLocalNativePlugin>('AudioLocalNative', {
  web: () => import('./audio-local-native.web').then((m) => new m.AudioLocalNativeWeb()),
});

/** Token de injeção do plugin, para permitir substituição em testes. */
export const AUDIO_LOCAL_NATIVE = new InjectionToken<AudioLocalNativePlugin>('AUDIO_LOCAL_NATIVE', {
  providedIn: 'root',
  factory: () => AudioLocalNative,
});
