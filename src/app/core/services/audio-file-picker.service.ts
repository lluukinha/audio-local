import { inject, Injectable } from '@angular/core';

import { AudioError } from '../errors/audio-error';
import { AttachedAudio } from '../models/audio-item.model';
import { AUDIO_LOCAL_NATIVE } from '../native/audio-local-native';
import type { TempAudioFile } from '../native/audio-local-native.definitions';
import {
  isAudioExtension,
  isAudioMimeType,
  isSafeRelativePath,
  mimeTypeForExtension,
  resolveAudioExtension,
} from '../../shared/utils/file-name.utils';

/**
 * Abre o seletor nativo restrito a áudio e normaliza o resultado.
 * O arquivo escolhido já chega copiado para o cache privado do app.
 */
@Injectable({ providedIn: 'root' })
export class AudioFilePickerService {
  private readonly native = inject(AUDIO_LOCAL_NATIVE);

  /** Retorna o áudio anexável ou null quando o usuário cancela. */
  async pick(): Promise<AttachedAudio | null> {
    let file: TempAudioFile;
    try {
      const result = await this.native.pickAudioFile();
      if (result.status === 'canceled' || !result.file) {
        return null;
      }
      file = result.file;
    } catch (error) {
      const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
      throw new AudioError(message.includes('invalid-audio') ? 'INVALID_AUDIO' : 'READ_FAILED', error);
    }
    return normalizeTempAudioFile(file, 'file-picker');
  }
}

/**
 * Validação compartilhada de arquivos temporários vindos do nativo
 * (seleção ou compartilhamento): caminho seguro, conteúdo identificado
 * como áudio e tamanho legível. Não confia apenas na extensão.
 */
export function normalizeTempAudioFile(
  file: TempAudioFile,
  source: AttachedAudio['source'],
): AttachedAudio {
  if (!isSafeRelativePath(file.relativePath)) {
    throw new AudioError('INVALID_AUDIO', `Caminho inseguro: ${file.relativePath}`);
  }
  if (file.sizeBytes <= 0) {
    throw new AudioError('READ_FAILED');
  }
  const extension =
    resolveAudioExtension(file.originalFileName, file.mimeType) ??
    (isAudioExtension(file.extension) ? file.extension.toLowerCase() : null);
  if (!extension) {
    throw new AudioError('INVALID_AUDIO');
  }
  const mimeType = isAudioMimeType(file.mimeType) ? file.mimeType : mimeTypeForExtension(extension);
  return {
    tempRelativePath: file.relativePath,
    originalFileName: file.originalFileName,
    mimeType,
    extension,
    sizeBytes: file.sizeBytes,
    durationMs: file.durationMs,
    source,
  };
}
