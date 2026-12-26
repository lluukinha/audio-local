import { inject, Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';

import { AudioError } from '../errors/audio-error';
import { AudioItem } from '../models/audio-item.model';
import { sanitizeExportFileName } from '../../shared/utils/file-name.utils';
import { FilesystemService } from './filesystem.service';

/**
 * Compartilha um áudio pela folha nativa do sistema. No Android o arquivo é
 * exposto por FileProvider com permissão temporária de leitura; no iOS pela
 * UIActivityViewController. O caminho privado nunca é exposto diretamente.
 */
@Injectable({ providedIn: 'root' })
export class AudioShareService {
  private readonly fs = inject(FilesystemService);

  async share(item: AudioItem): Promise<void> {
    const exists = await this.fs.exists(item.relativePath, 'data');
    if (!exists) {
      throw new AudioError('FILE_NOT_FOUND');
    }

    if (Capacitor.getPlatform() === 'web') {
      await this.baixarNoNavegador(item);
      return;
    }

    const uri = await this.fs.getUri(item.relativePath, 'data');
    try {
      await Share.share({ title: item.name, files: [uri] });
    } catch (error) {
      if (this.isCancelation(error)) {
        return;
      }
      throw new AudioError('SHARE_FAILED', error);
    }
  }

  /** No navegador (modo de demonstração), baixa o arquivo em vez de compartilhar. */
  private async baixarNoNavegador(item: AudioItem): Promise<void> {
    const base64 = await this.fs.readFileAsBase64(item.relativePath, 'data');
    const link = document.createElement('a');
    link.href = `data:${item.mimeType};base64,${base64}`;
    link.download = `${sanitizeExportFileName(item.name)}.${item.extension}`;
    link.click();
  }

  private isCancelation(error: unknown): boolean {
    const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
    return message.includes('cancel');
  }
}
