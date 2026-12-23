import { Component, computed, effect, inject, input, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonSpinner,
  IonTitle,
  IonToolbar,
  NavController,
  ViewWillEnter,
  ViewWillLeave,
} from '@ionic/angular/standalone';

import { mensagemDeErro } from '../../core/errors/audio-error';
import { MENSAGENS } from '../../core/i18n/mensagens';
import { AttachedAudio, AudioItem } from '../../core/models/audio-item.model';
import { AudioDeleteService } from '../../core/services/audio-delete.service';
import { AudioExportService } from '../../core/services/audio-export.service';
import { AudioPlayerService } from '../../core/services/audio-player.service';
import { AudioRenameService } from '../../core/services/audio-rename.service';
import { AudioRepositoryService } from '../../core/services/audio-repository.service';
import { AudioShareService } from '../../core/services/audio-share.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { LayoutService } from '../../core/services/layout.service';
import { TranscriptionService } from '../../core/services/transcription.service';
import { AudioCropService } from '../../shared/audio-crop/audio-crop.service';
import { AudioDatePipe } from '../../shared/pipes/audio-date.pipe';
import { DuracaoPipe } from '../../shared/pipes/duration.pipe';
import { TamanhoArquivoPipe } from '../../shared/pipes/file-size.pipe';
import { stripExtension } from '../../shared/utils/file-name.utils';
import { NOME_MAXIMO } from '../../shared/utils/name-validation';
import { origemLabel } from '../../shared/utils/source-label';

@Component({
  selector: 'app-audio-detail',
  templateUrl: './audio-detail.page.html',
  styleUrls: ['./audio-detail.page.scss'],
  host: { '[class.embutido]': 'audioId() !== undefined' },
  imports: [
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonSpinner,
    IonTitle,
    IonToolbar,
    AudioDatePipe,
    DuracaoPipe,
    TamanhoArquivoPipe,
  ],
})
export class AudioDetailPage implements OnInit, ViewWillEnter, ViewWillLeave {
  private readonly repository = inject(AudioRepositoryService);
  private readonly player = inject(AudioPlayerService);
  private readonly shareService = inject(AudioShareService);
  private readonly deleteService = inject(AudioDeleteService);
  private readonly renameService = inject(AudioRenameService);
  private readonly exportService = inject(AudioExportService);
  private readonly transcriptionService = inject(TranscriptionService);
  private readonly crop = inject(AudioCropService);
  private readonly feedback = inject(FeedbackService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly nav = inject(NavController);
  private readonly layout = inject(LayoutService);

  /** Informado quando os detalhes aparecem ao lado da lista; sem ele, vale o id da rota. */
  readonly audioId = input<string>();

  readonly msg = MENSAGENS;
  readonly origemLabel = origemLabel;

  private readonly aberto = signal<AudioItem | null>(null);
  /** Versão atual na biblioteca, para refletir um novo nome ou uma transcrição concluída. */
  readonly item = computed<AudioItem | null>(() => {
    const aberto = this.aberto();
    return this.repository.items().find((item) => item.id === aberto?.id) ?? aberto;
  });
  private readonly visivel = signal(false);
  readonly carregando = signal(true);
  readonly naoEncontrado = signal(false);
  readonly exportando = signal(false);
  readonly excluindo = signal(false);

  readonly transcrevendo = computed(() => {
    const andamento = this.transcriptionService.andamento();
    return andamento?.id === this.item()?.id ? andamento : null;
  });

  readonly posicaoMs = computed(() => {
    const estado = this.player.state();
    return estado.key === this.item()?.id ? estado.positionMs : 0;
  });
  readonly duracaoMs = computed(() => {
    const item = this.item();
    const estado = this.player.state();
    return (estado.key === item?.id ? estado.durationMs : null) ?? item?.durationMs ?? null;
  });
  readonly progresso = computed(() => {
    const total = this.duracaoMs() ?? 0;
    return total > 0 ? Math.min(100, (this.posicaoMs() / total) * 100) : 0;
  });

  constructor() {
    // O aparelho foi aberto com os detalhes na tela: passa para a lista com eles ao lado.
    effect(() => {
      if (this.visivel() && this.layout.dividido()) {
        this.layout.selecionar(this.idDaRota());
        void this.nav.navigateRoot('/audios', { animated: false });
      }
    });
  }

  ngOnInit(): void {
    // O Ionic só avisa que a tela entrou quando ela é uma página.
    if (this.audioId() !== undefined) {
      void this.carregar();
    }
  }

  ionViewWillEnter(): void {
    this.visivel.set(true);
    void this.carregar();
  }

  ionViewWillLeave(): void {
    this.visivel.set(false);
    // Ao abrir o aparelho, a mesma reprodução continua na tela dividida.
    if (!this.layout.dividido()) {
      this.player.stop();
    }
  }

  estaReproduzindo(): boolean {
    const item = this.item();
    return item !== null && this.player.isPlaying(item.id);
  }

  voltarParaLista(): void {
    void this.router.navigateByUrl('/audios');
  }

  async reproduzir(): Promise<void> {
    const item = this.item();
    if (!item) {
      return;
    }
    try {
      await this.player.toggle({
        key: item.id,
        relativePath: item.relativePath,
        directory: 'data',
        mimeType: item.mimeType,
      });
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'PLAYBACK_FAILED'));
    }
  }

  async compartilhar(): Promise<void> {
    const item = this.item();
    if (!item) {
      return;
    }
    try {
      await this.shareService.share(item);
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'SHARE_FAILED'));
    }
  }

  async renomear(): Promise<void> {
    const item = this.item();
    if (!item) {
      return;
    }
    try {
      if (await this.renameService.promptAndRename(item)) {
        await this.feedback.success(MENSAGENS.audioRenomeado);
      }
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'RENAME_FAILED'));
    }
  }

  async transcrever(): Promise<void> {
    const item = this.item();
    if (!item) {
      return;
    }
    try {
      await this.transcriptionService.transcrever(item);
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'TRANSCRIPTION_FAILED'));
    }
  }

  porcentagem(fracao: number): string {
    return `${Math.round(fracao * 100)}%`;
  }

  cancelarTranscricao(): void {
    this.transcriptionService.cancelar();
  }

  async copiarTranscricao(texto: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(texto);
      await this.feedback.success(MENSAGENS.textoCopiado);
    } catch {
      await this.feedback.error(MENSAGENS.copiarFalhou);
    }
  }

  /** Corta o áudio e pergunta se o trecho substitui o original ou vira um novo áudio. */
  async cortar(): Promise<void> {
    const item = this.item();
    if (!item) {
      return;
    }
    this.player.stop();
    const arquivo = {
      relativePath: item.relativePath,
      directory: 'data' as const,
      mimeType: item.mimeType,
    };
    let copia: AudioItem | null = null;
    await this.crop.abrir({
      arquivo,
      durationMs: item.durationMs ?? null,
      textoConfirmar: 'salvar',
      confirmar: async (intervalo) => {
        const destino = await this.feedback.choose({
          header: MENSAGENS.salvarCorteTitulo,
          message: item.transcription
            ? `${MENSAGENS.salvarCorteTexto} ${MENSAGENS.salvarCorteTranscricao}`
            : MENSAGENS.salvarCorteTexto,
          options: [
            { id: 'copia', text: MENSAGENS.salvarComoCopia },
            { id: 'substituir', text: MENSAGENS.substituirOriginal, destructive: true },
          ],
          cancelText: MENSAGENS.cancelar,
        });
        if (!destino || !intervalo) {
          return false;
        }
        const trecho = await this.crop.cortar(arquivo, intervalo);
        const attached: AttachedAudio = {
          tempRelativePath: trecho.relativePath,
          originalFileName: `${stripExtension(item.originalFileName)}.${trecho.extension}`,
          mimeType: trecho.mimeType,
          extension: trecho.extension,
          sizeBytes: trecho.sizeBytes,
          durationMs: trecho.durationMs,
          source: item.source,
        };
        try {
          if (destino === 'copia') {
            copia = await this.repository.saveAudio({ name: this.nomeDoCorte(item.name), attached });
          } else {
            await this.repository.replaceAudioFile(item.id, attached);
          }
        } finally {
          await this.repository.deleteTempFile(attached.tempRelativePath);
        }
        await this.feedback.success(
          destino === 'copia' ? MENSAGENS.novoAudioSalvo : MENSAGENS.audioCortado,
        );
        return true;
      },
    });
    if (copia) {
      await this.router.navigate(['/audios', (copia as AudioItem).id]);
    }
  }

  async excluir(): Promise<void> {
    const item = this.item();
    if (!item || this.excluindo()) {
      return;
    }
    this.excluindo.set(true);
    try {
      if (await this.deleteService.confirmAndDelete(item)) {
        await this.router.navigateByUrl('/audios', { replaceUrl: true });
        await this.feedback.success(MENSAGENS.audioExcluido);
      }
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'DELETE_FAILED'));
    } finally {
      this.excluindo.set(false);
    }
  }

  async salvarCopia(): Promise<void> {
    const item = this.item();
    if (!item || this.exportando()) {
      return;
    }
    this.exportando.set(true);
    try {
      const resultado = await this.exportService.saveCopy(item);
      if (resultado === 'saved') {
        await this.feedback.success(MENSAGENS.copiaSalva);
      }
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'EXPORT_FAILED'));
    } finally {
      this.exportando.set(false);
    }
  }

  private nomeDoCorte(nome: string): string {
    const sufixo = ` ${MENSAGENS.sufixoDeCorte}`;
    return `${nome.slice(0, NOME_MAXIMO - sufixo.length).trimEnd()}${sufixo}`;
  }

  private idDaRota(): string {
    return this.route.snapshot.paramMap.get('id') ?? '';
  }

  private async carregar(): Promise<void> {
    this.carregando.set(true);
    this.naoEncontrado.set(false);
    const id = this.audioId() ?? this.idDaRota();
    try {
      const encontrado = await this.repository.findById(id);
      if (encontrado) {
        this.aberto.set(encontrado);
      } else {
        this.naoEncontrado.set(true);
      }
    } catch {
      this.naoEncontrado.set(true);
    } finally {
      this.carregando.set(false);
    }
  }
}
