import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonBadge,
  IonButton,
  IonCard,
  IonContent,
  IonHeader,
  IonIcon,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ViewWillEnter,
  ViewWillLeave,
} from '@ionic/angular/standalone';

import { mensagemDeErro } from '../../core/errors/audio-error';
import { MENSAGENS } from '../../core/i18n/mensagens';
import { AudioItem } from '../../core/models/audio-item.model';
import { AudioDeleteService } from '../../core/services/audio-delete.service';
import { AudioExportService } from '../../core/services/audio-export.service';
import { AudioPlayerService } from '../../core/services/audio-player.service';
import { AudioRepositoryService } from '../../core/services/audio-repository.service';
import { AudioShareService } from '../../core/services/audio-share.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { AudioDatePipe } from '../../shared/pipes/audio-date.pipe';
import { DuracaoPipe } from '../../shared/pipes/duration.pipe';

@Component({
  selector: 'app-audio-list',
  templateUrl: './audio-list.page.html',
  styleUrls: ['./audio-list.page.scss'],
  imports: [
    IonBadge,
    IonButton,
    IonCard,
    IonContent,
    IonHeader,
    IonIcon,
    IonSpinner,
    IonTitle,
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
  private readonly exportService = inject(AudioExportService);
  private readonly feedback = inject(FeedbackService);
  private readonly router = inject(Router);

  readonly msg = MENSAGENS;
  readonly itens = this.repository.items;
  readonly erroCarregamento = this.repository.loadError;
  readonly carregando = signal(true);
  readonly exportandoId = signal<string | null>(null);
  readonly excluindoId = signal<string | null>(null);

  ionViewWillEnter(): void {
    void this.repository
      .init()
      .catch(() => undefined)
      .finally(() => this.carregando.set(false));
  }

  ionViewWillLeave(): void {
    this.player.stop();
  }

  estaReproduzindo(item: AudioItem): boolean {
    return this.player.isPlaying(item.id);
  }

  estaAtivo(item: AudioItem): boolean {
    return this.player.isActive(item.id);
  }

  abrirDetalhes(item: AudioItem): void {
    void this.router.navigate(['/audios', item.id]);
  }

  adicionar(): void {
    void this.router.navigateByUrl('/audios/novo');
  }

  async reproduzir(item: AudioItem, event: Event): Promise<void> {
    event.stopPropagation();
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

  async compartilhar(item: AudioItem, event: Event): Promise<void> {
    event.stopPropagation();
    try {
      await this.shareService.share(item);
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'SHARE_FAILED'));
    }
  }

  async excluir(item: AudioItem, event: Event): Promise<void> {
    event.stopPropagation();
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

  async salvarCopia(item: AudioItem, event: Event): Promise<void> {
    event.stopPropagation();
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
