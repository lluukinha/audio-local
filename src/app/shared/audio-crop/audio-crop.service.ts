import { inject, Injectable, signal } from '@angular/core';
import { ModalController } from '@ionic/angular/standalone';

import { AudioError } from '../../core/errors/audio-error';
import type { MensagemChave } from '../../core/i18n/mensagens';
import type { RecordingResult } from '../../core/native/audio-local-native.definitions';
import { AUDIO_LOCAL_NATIVE } from '../../core/native/audio-local-native';
import type { ArquivoDeAudio } from '../../core/services/audio-decoder.service';
import { AudioCropComponent } from './audio-crop.component';

export interface Intervalo {
  startMs: number;
  endMs: number;
}

export interface OpcoesDeCorte {
  arquivo: ArquivoDeAudio & { mimeType: string };
  durationMs: number | null;
  /** Corte feito antes, para continuar de onde parou. */
  intervalo?: Intervalo;
  textoConfirmar: MensagemChave;
  /**
   * Recebe a escolha; `null` significa o áudio inteiro. O painel mostra o andamento e
   * os erros, e só fecha quando o retorno é `true`.
   */
  confirmar: (intervalo: Intervalo | null) => Promise<boolean>;
}

/** Abre o painel de corte e grava o trecho escolhido em um arquivo temporário. */
@Injectable({ providedIn: 'root' })
export class AudioCropService {
  private readonly modalCtrl = inject(ModalController);
  private readonly native = inject(AUDIO_LOCAL_NATIVE);

  async abrir(opcoes: OpcoesDeCorte): Promise<void> {
    const ocupado = signal(false);
    const modal = await this.modalCtrl.create({
      component: AudioCropComponent,
      componentProps: { opcoes, ocupado },
      // O botão voltar do aparelho não interrompe um corte sendo gravado.
      canDismiss: () => Promise.resolve(!ocupado()),
    });
    await modal.present();
    await modal.onDidDismiss();
  }

  /** O arquivo de origem não é alterado. */
  async cortar(arquivo: ArquivoDeAudio, intervalo: Intervalo): Promise<RecordingResult> {
    try {
      return await this.native.trimAudio({
        relativePath: arquivo.relativePath,
        directory: arquivo.directory,
        startMs: Math.round(intervalo.startMs),
        endMs: Math.round(intervalo.endMs),
      });
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : String(error);
      throw new AudioError(mensagem.includes('no space') ? 'NO_SPACE' : 'CROP_FAILED', error);
    }
  }
}
