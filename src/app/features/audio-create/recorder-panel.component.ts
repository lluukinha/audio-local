import { Component, effect, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import {
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
  ModalController,
  ViewWillLeave,
} from '@ionic/angular/standalone';

import { AudioError, mensagemDeErro } from '../../core/errors/audio-error';
import { MENSAGENS } from '../../core/i18n/mensagens';
import type { RecordingResult } from '../../core/native/audio-local-native.definitions';
import { AudioPlayerService } from '../../core/services/audio-player.service';
import { AudioRecorderService } from '../../core/services/audio-recorder.service';
import { AudioRepositoryService } from '../../core/services/audio-repository.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { DuracaoPipe } from '../../shared/pipes/duration.pipe';

/**
 * Painel de gravação apresentado como modal dentro da tela de cadastro
 * (não é uma quarta página). Ações: Iniciar, Parar, Usar gravação, Descartar.
 */
@Component({
  selector: 'app-recorder-panel',
  templateUrl: './recorder-panel.component.html',
  styleUrls: ['./recorder-panel.component.scss'],
  imports: [IonButtons, IonContent, IonHeader, IonIcon, IonTitle, IonToolbar, DuracaoPipe],
})
export class RecorderPanelComponent implements ViewWillLeave {
  private readonly modalCtrl = inject(ModalController);
  private readonly repository = inject(AudioRepositoryService);
  private readonly feedback = inject(FeedbackService);

  readonly ios = Capacitor.getPlatform() === 'ios';
  private readonly player = inject(AudioPlayerService);
  private readonly previaKey = 'previa-gravacao';
  readonly recorder = inject(AudioRecorderService);
  readonly msg = MENSAGENS;

  readonly resultado = signal<RecordingResult | null>(null);
  readonly permissaoNegada = signal(false);

  private consumido = false;

  constructor() {
    // Gravação encerrada pelo sistema (chamada, perda de foco): adota o trecho parcial.
    effect(() => {
      if (this.recorder.autoStopped() !== null && this.resultado() === null) {
        const parcial = this.recorder.consumeAutoStopped();
        if (parcial) {
          this.resultado.set(parcial);
          void this.feedback.info(MENSAGENS.gravacaoInterrompida);
        }
      }
    });
  }

  ionViewWillLeave(): void {
    this.pararPrevia();
    // Fechamento sem "Usar gravação" (backdrop, botão voltar): descarta tudo.
    if (this.consumido) {
      return;
    }
    void this.limparRecursos();
  }

  async iniciar(): Promise<void> {
    this.permissaoNegada.set(false);
    if (this.resultado() !== null) {
      await this.descartarResultado();
    }
    try {
      await this.recorder.start();
    } catch (error) {
      if (error instanceof AudioError && error.code === 'MIC_PERMISSION_DENIED') {
        this.permissaoNegada.set(true);
      }
      await this.feedback.error(mensagemDeErro(error, 'RECORDING_FAILED'));
    }
  }

  async parar(): Promise<void> {
    try {
      const resultado = await this.recorder.stop();
      this.resultado.set(resultado);
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'RECORDING_FAILED'));
    }
  }

  previaAtiva(): boolean {
    return this.player.isPlaying(this.previaKey);
  }

  async alternarPrevia(): Promise<void> {
    const arquivo = this.resultado();
    if (!arquivo || this.player.state().status === 'loading') {
      return;
    }
    try {
      await this.player.toggle({
        key: this.previaKey,
        relativePath: arquivo.relativePath,
        directory: 'cache',
        mimeType: arquivo.mimeType,
      });
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'PLAYBACK_FAILED'));
    } finally {
      if (this.consumido || this.resultado() !== arquivo) {
        this.pararPrevia();
      }
    }
  }

  private pararPrevia(): void {
    if (this.ios && this.player.isActive(this.previaKey)) {
      this.player.stop();
    }
  }

  async usar(): Promise<void> {
    const resultado = this.resultado();
    if (!resultado) {
      return;
    }
    this.pararPrevia();
    this.consumido = true;
    await this.modalCtrl.dismiss(resultado, 'use');
  }

  async descartar(): Promise<void> {
    await this.limparRecursos();
    await this.modalCtrl.dismiss(null, 'discard');
  }

  async fechar(): Promise<void> {
    await this.descartar();
  }

  async abrirConfiguracoes(): Promise<void> {
    await this.recorder.openAppSettings();
  }

  private async descartarResultado(): Promise<void> {
    const resultado = this.resultado();
    if (resultado) {
      this.pararPrevia();
      this.resultado.set(null);
      await this.repository.deleteTempFile(resultado.relativePath);
    }
  }

  private async limparRecursos(): Promise<void> {
    if (this.recorder.status() === 'recording') {
      await this.recorder.discard();
    }
    await this.descartarResultado();
  }
}
