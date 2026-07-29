import { MENSAGENS } from '../../core/i18n/mensagens';
import { AudioSource } from '../../core/models/audio-item.model';

/** Rótulo em pt-BR para a origem de um áudio. */
export function origemLabel(source: AudioSource): string {
  switch (source) {
    case 'recording':
      return MENSAGENS.origemGravacao;
    case 'file-picker':
      return MENSAGENS.origemArquivo;
    case 'external-share':
      return MENSAGENS.origemCompartilhamento;
  }
}
