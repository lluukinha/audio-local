import { inject, Injectable } from '@angular/core';

import { MENSAGENS } from '../i18n/mensagens';
import { AudioItem } from '../models/audio-item.model';
import { AudioPlayerService } from './audio-player.service';
import { AudioRepositoryService } from './audio-repository.service';
import { FeedbackService } from './feedback.service';

/** Exclusão definitiva de um áudio, sempre precedida de confirmação. */
@Injectable({ providedIn: 'root' })
export class AudioDeleteService {
  private readonly repository = inject(AudioRepositoryService);
  private readonly player = inject(AudioPlayerService);
  private readonly feedback = inject(FeedbackService);

  /** Retorna `false` se o usuário cancelar; lança AudioError em caso de falha. */
  async confirmAndDelete(item: AudioItem): Promise<boolean> {
    const confirmado = await this.feedback.confirm({
      header: MENSAGENS.excluirTitulo,
      message: `“${item.name}” ${MENSAGENS.excluirTexto}`,
      confirmText: MENSAGENS.excluir,
      cancelText: MENSAGENS.cancelar,
      destructive: true,
    });
    if (!confirmado) {
      return false;
    }
    if (this.player.isActive(item.id)) {
      this.player.stop();
    }
    await this.repository.deleteAudio(item.id);
    return true;
  }
}
