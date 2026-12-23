import { inject, Injectable } from '@angular/core';

import { NOME_MAXIMO, validateAudioName } from '../../shared/utils/name-validation';
import { MENSAGENS } from '../i18n/mensagens';
import { AudioItem } from '../models/audio-item.model';
import { AudioRepositoryService } from './audio-repository.service';
import { FeedbackService } from './feedback.service';

/** Pede um novo nome ao usuário e o grava na biblioteca. */
@Injectable({ providedIn: 'root' })
export class AudioRenameService {
  private readonly repository = inject(AudioRepositoryService);
  private readonly feedback = inject(FeedbackService);

  /** Retorna o item renomeado, ou `null` se o usuário cancelar ou não mudar o nome. */
  async promptAndRename(item: AudioItem): Promise<AudioItem | null> {
    const digitado = await this.feedback.prompt({
      header: MENSAGENS.renomearTitulo,
      label: MENSAGENS.nomeDoAudio,
      value: item.name,
      maxLength: NOME_MAXIMO,
      confirmText: MENSAGENS.salvar,
      cancelText: MENSAGENS.cancelar,
      validate: (valor) => {
        const { error } = validateAudioName(valor);
        if (error === null) {
          return null;
        }
        return error === 'muito-longo' ? MENSAGENS.nomeMuitoLongo : MENSAGENS.nomeObrigatorio;
      },
    });
    if (digitado === null || digitado.trim() === item.name) {
      return null;
    }
    return this.repository.renameAudio(item.id, digitado);
  }
}
