import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonPopover,
  IonSpinner,
  IonToolbar,
  ViewWillEnter,
  ViewWillLeave,
} from '@ionic/angular/standalone';

import { mensagemDeErro } from '../../core/errors/audio-error';
import { MensagemChave, MENSAGENS } from '../../core/i18n/mensagens';
import { AudioItem } from '../../core/models/audio-item.model';
import { AudioDeleteService } from '../../core/services/audio-delete.service';
import { AudioExportService } from '../../core/services/audio-export.service';
import { AudioPlayerService } from '../../core/services/audio-player.service';
import { AudioRenameService } from '../../core/services/audio-rename.service';
import { AudioRepositoryService } from '../../core/services/audio-repository.service';
import { AudioShareService } from '../../core/services/audio-share.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { LayoutService } from '../../core/services/layout.service';
import { BottomNavComponent } from '../../shared/components/bottom-nav.component';
import { AudioDatePipe } from '../../shared/pipes/audio-date.pipe';
import { DuracaoPipe } from '../../shared/pipes/duration.pipe';
import { buscarAudios } from '../../shared/utils/audio-search';
import { AudioDetailPage } from '../audio-detail/audio-detail.page';

type OpcaoId = 'detalhes' | 'renomear' | 'compartilhar' | 'salvar-copia' | 'excluir';

@Component({
  selector: 'app-audio-list',
  templateUrl: './audio-list.page.html',
  styleUrls: ['./audio-list.page.scss'],
  imports: [
    AudioDetailPage,
    BottomNavComponent,
    IonContent,
    IonFooter,
    IonHeader,
    IonIcon,
    IonPopover,
    IonSpinner,
    IonToolbar,
    AudioDatePipe,
    DuracaoPipe,
  ],
})
export class AudioListPage implements ViewWillEnter, ViewWillLeave {
  private readonly repository = inject(AudioRepositoryService);
  private readonly player = inject(AudioPlayerService);
  private readonly shareService = inject(AudioShareService);
  private readonly deleteService = inject(AudioDeleteService);
  private readonly renameService = inject(AudioRenameService);
  private readonly exportService = inject(AudioExportService);
  private readonly feedback = inject(FeedbackService);
  private readonly router = inject(Router);
  private readonly layout = inject(LayoutService);

  readonly msg = MENSAGENS;
  readonly itens = this.repository.items;
  readonly busca = signal('');
  readonly resultados = computed(() => buscarAudios(this.itens(), this.busca()));
  readonly erroCarregamento = this.repository.loadError;
  readonly carregando = signal(true);
  readonly exportandoId = signal<string | null>(null);
  readonly excluindoId = signal<string | null>(null);

  readonly opcoes: readonly { id: OpcaoId; rotulo: MensagemChave }[] = [
    { id: 'detalhes', rotulo: 'verDetalhes' },
    { id: 'renomear', rotulo: 'renomear' },
    { id: 'compartilhar', rotulo: 'compartilhar' },
    { id: 'salvar-copia', rotulo: 'salvarCopia' },
    { id: 'excluir', rotulo: 'excluir' },
  ];
  readonly menuItem = signal<AudioItem | null>(null);
  readonly menuEvento = signal<Event | undefined>(undefined);

  /** Áudio carregado no player, mostrado na barra inferior. */
  readonly ativo = computed(() => {
    const { key } = this.player.state();
    return this.itens().find((item) => item.id === key) ?? null;
  });

  /** Lista à esquerda e detalhes à direita, em dobráveis abertos. */
  readonly dividido = computed(() => this.layout.dividido() && this.itens().length > 0);
  readonly selecionado = computed(() => {
    const id = this.layout.selecionadoId();
    return this.dividido() ? (this.itens().find((item) => item.id === id) ?? null) : null;
  });
  /** Os detalhes ao lado já mostram a reprodução; a barra só aparece para outro áudio. */
  readonly noTocador = computed(() => {
    const ativo = this.ativo();
    return ativo?.id === this.selecionado()?.id ? null : ativo;
  });

  private escolhaPendente: { opcao: OpcaoId; item: AudioItem } | null = null;
  private manterReproducao = false;

  ionViewWillEnter(): void {
    void this.repository
      .init()
      .catch(() => undefined)
      .finally(() => this.carregando.set(false));
  }

  ionViewWillLeave(): void {
    // Os detalhes do áudio que está tocando continuam a mesma reprodução.
    if (!this.manterReproducao) {
      this.player.stop();
    }
    this.manterReproducao = false;
  }

  estaReproduzindo(item: AudioItem): boolean {
    return this.player.isPlaying(item.id);
  }

  estaAtivo(item: AudioItem): boolean {
    return this.player.isActive(item.id);
  }

  posicaoMs(): number {
    return this.player.state().positionMs;
  }

  /** Percentual já reproduzido do áudio ativo. */
  progresso(item: AudioItem): number {
    const { positionMs, durationMs } = this.player.state();
    const total = durationMs ?? item.durationMs ?? 0;
    return total > 0 ? Math.min(100, (positionMs / total) * 100) : 0;
  }

  abrirMenu(item: AudioItem, event: Event): void {
    this.menuEvento.set(event);
    this.menuItem.set(item);
  }

  escolher(opcao: OpcaoId): void {
    const item = this.menuItem();
    this.escolhaPendente = item && { opcao, item };
    this.menuItem.set(null);
  }

  /** A ação só roda depois que o menu fecha, para não disputar foco com diálogos. */
  menuFechado(): void {
    this.menuItem.set(null);
    const escolha = this.escolhaPendente;
    this.escolhaPendente = null;
    if (!escolha) {
      return;
    }
    switch (escolha.opcao) {
      case 'detalhes':
        this.abrirDetalhes(escolha.item);
        break;
      case 'renomear':
        void this.renomear(escolha.item);
        break;
      case 'compartilhar':
        void this.compartilhar(escolha.item);
        break;
      case 'salvar-copia':
        void this.salvarCopia(escolha.item);
        break;
      case 'excluir':
        void this.excluir(escolha.item);
        break;
    }
  }

  abrirDetalhes(item: AudioItem): void {
    this.layout.selecionar(item.id);
    if (this.dividido()) {
      return;
    }
    this.manterReproducao = this.estaAtivo(item);
    void this.router.navigate(['/audios', item.id]);
  }

  onBusca(event: Event): void {
    this.busca.set((event.target as HTMLInputElement).value);
  }

  limparBusca(campo: HTMLInputElement): void {
    this.busca.set('');
    campo.focus();
  }

  /** Tocar na linha reproduz e, com a tela dividida, também mostra os detalhes ao lado. */
  async tocarLinha(item: AudioItem): Promise<void> {
    this.layout.selecionar(item.id);
    await this.reproduzir(item);
  }

  adicionar(): void {
    void this.router.navigateByUrl('/audios/novo');
  }

  async reproduzir(item: AudioItem): Promise<void> {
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

  async compartilhar(item: AudioItem): Promise<void> {
    try {
      await this.shareService.share(item);
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'SHARE_FAILED'));
    }
  }

  async renomear(item: AudioItem): Promise<void> {
    try {
      if (await this.renameService.promptAndRename(item)) {
        await this.feedback.success(MENSAGENS.audioRenomeado);
      }
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'RENAME_FAILED'));
    }
  }

  async excluir(item: AudioItem): Promise<void> {
    if (this.excluindoId() !== null) {
      return;
    }
    this.excluindoId.set(item.id);
    try {
      if (await this.deleteService.confirmAndDelete(item)) {
        await this.feedback.success(MENSAGENS.audioExcluido);
      }
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'DELETE_FAILED'));
    } finally {
      this.excluindoId.set(null);
    }
  }

  async salvarCopia(item: AudioItem): Promise<void> {
    if (this.exportandoId() !== null) {
      return;
    }
    this.exportandoId.set(item.id);
    try {
      const resultado = await this.exportService.saveCopy(item);
      if (resultado === 'saved') {
        await this.feedback.success(MENSAGENS.copiaSalva);
      }
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'EXPORT_FAILED'));
    } finally {
      this.exportandoId.set(null);
    }
  }
}
