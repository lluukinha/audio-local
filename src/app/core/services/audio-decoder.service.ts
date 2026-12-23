import { inject, Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';

import { AudioError } from '../errors/audio-error';
import { AppDirectory, FilesystemService } from './filesystem.service';

export interface ArquivoDeAudio {
  relativePath: string;
  directory: AppDirectory;
}

/** Lê um áudio do aparelho e o converte em amostras, para transcrição e forma de onda. */
@Injectable({ providedIn: 'root' })
export class AudioDecoderService {
  private readonly fs = inject(FilesystemService);

  /** Amostras em um único canal, na taxa pedida. */
  async decodificarMono(arquivo: ArquivoDeAudio, taxa: number): Promise<Float32Array> {
    const bytes = await this.lerBytes(arquivo);
    let audio: AudioBuffer;
    try {
      audio = await new OfflineAudioContext(1, 1, taxa).decodeAudioData(bytes);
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

  private async lerBytes({ relativePath, directory }: ArquivoDeAudio): Promise<ArrayBuffer> {
    if (Capacitor.getPlatform() === 'web') {
      const binary = atob(await this.fs.readFileAsBase64(relativePath, directory));
      return Uint8Array.from(binary, (c) => c.charCodeAt(0)).buffer;
    }
    const uri = await this.fs.getUri(relativePath, directory);
    const resposta = await fetch(Capacitor.convertFileSrc(uri));
    return resposta.arrayBuffer();
  }
}
