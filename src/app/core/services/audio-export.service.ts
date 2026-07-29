import { inject, Injectable } from '@angular/core';

import { AudioError } from '../errors/audio-error';
import { AudioItem } from '../models/audio-item.model';
import { AUDIO_LOCAL_NATIVE } from '../native/audio-local-native';
import { sanitizeExportFileName } from '../../shared/utils/file-name.utils';
import { FilesystemService } from './filesystem.service';

export type ExportOutcome = 'saved' | 'canceled';

/**
 * "Salvar cópia": o usuário escolhe o destino pelo seletor do sistema
 * (Storage Access Framework no Android, UIDocumentPicker no iOS).
 * O arquivo original nunca é movido nem alterado.
 */
@Injectable({ providedIn: 'root' })
export class AudioExportService {
  private readonly fs = inject(FilesystemService);
  private readonly native = inject(AUDIO_LOCAL_NATIVE);

  async saveCopy(item: AudioItem): Promise<ExportOutcome> {
    const exists = await this.fs.exists(item.relativePath, 'data');
    if (!exists) {
      throw new AudioError('FILE_NOT_FOUND');
    }
    const suggestedName = `${sanitizeExportFileName(item.name)}.${item.extension}`;
    try {
      const result = await this.native.saveCopy({
        relativePath: item.relativePath,
        suggestedName,
        mimeType: item.mimeType,
      });
      return result.status;
    } catch (error) {
      throw new AudioError(this.isNoSpaceError(error) ? 'NO_SPACE' : 'EXPORT_FAILED', error);
    }
  }

  private isNoSpaceError(error: unknown): boolean {
    const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
    return message.includes('enospc') || message.includes('no space') || message.includes('espaço');
  }
}
