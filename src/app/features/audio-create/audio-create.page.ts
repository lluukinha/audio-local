import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ModalController,
  ViewWillLeave,
} from '@ionic/angular/standalone';

import { mensagemDeErro } from '../../core/errors/audio-error';
import { MENSAGENS } from '../../core/i18n/mensagens';
import { AttachedAudio } from '../../core/models/audio-item.model';
import type { RecordingResult } from '../../core/native/audio-local-native.definitions';
import { AudioFilePickerService } from '../../core/services/audio-file-picker.service';
import { AudioPlayerService } from '../../core/services/audio-player.service';
import { AudioRepositoryService } from '../../core/services/audio-repository.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { IncomingShareService } from '../../core/services/incoming-share.service';
import { DuracaoPipe } from '../../shared/pipes/duration.pipe';
import { TamanhoArquivoPipe } from '../../shared/pipes/file-size.pipe';
import { stripExtension } from '../../shared/utils/file-name.utils';
import { validateAudioName } from '../../shared/utils/name-validation';
import { origemLabel } from '../../shared/utils/source-label';
import { RecorderPanelComponent } from './recorder-panel.component';

const PREVIA_KEY = 'previa';

@Component({
  selector: 'app-audio-create',
  templateUrl: './audio-create.page.html',
  styleUrls: ['./audio-create.page.scss'],
  imports: [
    IonBackButton,
    IonButton,
    IonButtons,
    IonCard,
    IonContent,
    IonHeader,
    IonIcon,
    IonInput,
    IonSpinner,
    IonTitle,
    IonToolbar,
    DuracaoPipe,
    TamanhoArquivoPipe,
  ],
})
export class AudioCreatePage implements ViewWillLeave {
  private readonly repository = inject(AudioRepositoryService);
  private readonly picker = inject(AudioFilePickerService);
  private readonly incoming = inject(IncomingShareService);
  private readonly player = inject(AudioPlayerService);
  private readonly feedback = inject(FeedbackService);
  private readonly router = inject(Router);
  private readonly modalCtrl = inject(ModalController);

  readonly msg = MENSAGENS;
  readonly origemLabel = origemLabel;

  readonly nome = signal('');
  readonly nomeTocado = signal(false);
  readonly anexo = signal<AttachedAudio | null>(null);
  readonly salvando = signal(false);

  readonly validacaoNome = computed(() => validateAudioName(this.nome()));
  readonly erroNome = computed(() => {
    const validacao = this.validacaoNome();
    if (validacao.valid) {
      return '';
    }
    return validacao.error === 'muito-longo' ? MENSAGENS.nomeMuitoLongo : MENSAGENS.nomeObrigatorio;
  });
  readonly podeSalvar = computed(
    () => this.validacaoNome().valid && this.anexo() !== null && !this.salvando(),
  );

  private salvo = false;

  constructor() {
    // Compartilhamentos externos entregues enquanto a tela está aberta
    // (ou preparados antes da navegação inicial).
    effect(() => {
      if (this.incoming.pending() !== null) {
        void this.adotarCompartilhamento();
      }
    });
  }

  ionViewWillLeave(): void {
    this.player.stop();
  }

  onNomeInput(event: Event): void {
    const value = (event as CustomEvent<{ value?: string | null }>).detail?.value ?? '';
    this.nome.set(value);
  }

  onNomeBlur(): void {
    this.nomeTocado.set(true);
  }

  previaAtiva(): boolean {
    return this.player.isPlaying(PREVIA_KEY);
  }

  async gravar(): Promise<void> {
    if (this.salvando()) {
      return;
    }
    if (this.anexo() !== null) {
      const substituir = await this.confirmarSubstituicao();
      if (!substituir) {
        return;
      }
    }
    this.player.stop();
    const modal = await this.modalCtrl.create({ component: RecorderPanelComponent });
    await modal.present();
    const { data, role } = await modal.onWillDismiss<RecordingResult>();
    if (role === 'use' && data) {
      await this.removerAnexoAtual();
      this.anexar(this.gravacaoParaAnexo(data));
    }
  }

  async selecionarArquivo(): Promise<void> {
    if (this.salvando()) {
      return;
    }
    if (this.anexo() !== null) {
      const substituir = await this.confirmarSubstituicao();
      if (!substituir) {
        return;
      }
    }
    try {
      const escolhido = await this.picker.pick();
      if (!escolhido) {
        return;
      }
      await this.removerAnexoAtual();
      this.anexar(escolhido);
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'READ_FAILED'));
    }
  }

  async removerArquivo(): Promise<void> {
    if (this.salvando()) {
      return;
    }
    await this.removerAnexoAtual();
  }

  async alternarPrevia(): Promise<void> {
    const anexo = this.anexo();
    if (!anexo) {
      return;
    }
    try {
      await this.player.toggle({
        key: PREVIA_KEY,
        relativePath: anexo.tempRelativePath,
        directory: 'cache',
        mimeType: anexo.mimeType,
      });
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'PLAYBACK_FAILED'));
    }
  }

  async salvar(): Promise<void> {
    this.nomeTocado.set(true);
    const anexo = this.anexo();
    if (!this.podeSalvar() || !anexo) {
      if (!anexo) {
        await this.feedback.error(MENSAGENS.arquivoObrigatorio);
      }
      return;
    }
    this.salvando.set(true);
    try {
      const item = await this.repository.saveAudio({ name: this.nome(), attached: anexo });
      this.player.stop();
      this.salvo = true;
      this.anexo.set(null);
      await this.feedback.success(MENSAGENS.audioSalvo);
      await this.router.navigate(['/audios', item.id], { replaceUrl: true });
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'SAVE_FAILED'));
    } finally {
      this.salvando.set(false);
    }
  }

  /** Usado pelo guard de saída. Ao descartar, remove os temporários criados. */
  async confirmarSaida(): Promise<boolean> {
    if (!this.temAlteracoesNaoSalvas()) {
      return true;
    }
    const descartar = await this.feedback.confirm({
      header: MENSAGENS.descartarTitulo,
      message: MENSAGENS.descartarTexto,
      confirmText: MENSAGENS.descartarConfirmar,
      cancelText: MENSAGENS.continuarEditando,
      destructive: true,
    });
    if (descartar) {
      await this.descartarTudo();
    }
    return descartar;
  }

  private temAlteracoesNaoSalvas(): boolean {
    return !this.salvo && (this.anexo() !== null || this.nome().trim().length > 0);
  }

  private async adotarCompartilhamento(): Promise<void> {
    const recebido = this.incoming.consumePending();
    if (!recebido) {
      return;
    }
    if (this.anexo() !== null) {
      const substituir = await this.confirmarSubstituicao();
      if (!substituir) {
        await this.repository.deleteTempFile(recebido.tempRelativePath);
        return;
      }
      await this.removerAnexoAtual();
    }
    this.anexar(recebido);
    await this.feedback.info(MENSAGENS.audioRecebido);
  }

  private anexar(anexo: AttachedAudio): void {
    this.player.stop();
    this.anexo.set(anexo);
    if (this.nome().trim().length === 0 && anexo.source !== 'recording') {
      this.nome.set(stripExtension(anexo.originalFileName).slice(0, 100));
    }
  }

  private confirmarSubstituicao(): Promise<boolean> {
    return this.feedback.confirm({
      header: MENSAGENS.substituirTitulo,
      message: MENSAGENS.substituirTexto,
      confirmText: MENSAGENS.substituirConfirmar,
      cancelText: MENSAGENS.cancelar,
    });
  }

  private async removerAnexoAtual(): Promise<void> {
    const atual = this.anexo();
    if (!atual) {
      return;
    }
    this.player.stop();
    this.anexo.set(null);
    await this.repository.deleteTempFile(atual.tempRelativePath);
  }

  private async descartarTudo(): Promise<void> {
    await this.removerAnexoAtual();
    this.nome.set('');
    this.nomeTocado.set(false);
  }

  private gravacaoParaAnexo(resultado: RecordingResult): AttachedAudio {
    const agora = new Date();
    const dd = String(agora.getDate()).padStart(2, '0');
    const mm = String(agora.getMonth() + 1).padStart(2, '0');
    const hh = String(agora.getHours()).padStart(2, '0');
    const min = String(agora.getMinutes()).padStart(2, '0');
    return {
      tempRelativePath: resultado.relativePath,
      originalFileName: `Gravação ${dd}-${mm}-${agora.getFullYear()} ${hh}h${min}.${resultado.extension}`,
      mimeType: resultado.mimeType,
      extension: resultado.extension,
      sizeBytes: resultado.sizeBytes,
      durationMs: resultado.durationMs,
      source: 'recording',
    };
  }
}
