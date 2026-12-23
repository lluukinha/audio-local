import { Component, inject, OnInit } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { App } from '@capacitor/app';
import { addIcons } from 'ionicons';
import {
  addOutline,
  alertCircleOutline,
  arrowBackOutline,
  checkmarkOutline,
  cogOutline,
  closeOutline,
  copyOutline,
  createOutline,
  cutOutline,
  documentTextOutline,
  downloadOutline,
  ellipsisHorizontal,
  folderOpenOutline,
  listOutline,
  micOutline,
  musicalNotesOutline,
  pause,
  play,
  searchOutline,
  settingsOutline,
  shareOutline,
  stopOutline,
  trashOutline,
} from 'ionicons/icons';

import { AudioPlayerService } from './core/services/audio-player.service';
import { AudioRecorderService } from './core/services/audio-recorder.service';
import { AudioRepositoryService } from './core/services/audio-repository.service';
import { IncomingShareService } from './core/services/incoming-share.service';
import { LanguageService } from './core/services/language.service';
import { ThemeService } from './core/services/theme.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent implements OnInit {
  private readonly repository = inject(AudioRepositoryService);
  private readonly incomingShare = inject(IncomingShareService);
  private readonly player = inject(AudioPlayerService);
  private readonly language = inject(LanguageService);
  private readonly theme = inject(ThemeService);
  private readonly recorder = inject(AudioRecorderService);

  /** Anúncios de reprodução para leitores de tela (região aria-live). */
  readonly announcement = this.player.announcement;

  constructor() {
    addIcons({
      addOutline,
      alertCircleOutline,
      arrowBackOutline,
      checkmarkOutline,
      cogOutline,
      closeOutline,
      copyOutline,
      createOutline,
      cutOutline,
      documentTextOutline,
      downloadOutline,
      ellipsisHorizontal,
      folderOpenOutline,
      listOutline,
      micOutline,
      musicalNotesOutline,
      pause,
      play,
      searchOutline,
      settingsOutline,
      shareOutline,
      stopOutline,
      trashOutline,
    });
  }

  ngOnInit(): void {
    this.language.init();
    this.theme.init();
    void this.bootstrap();
  }

  private async bootstrap(): Promise<void> {
    try {
      await this.repository.init();
    } catch (error) {
      console.error('[AudioLocal] Falha na inicialização do repositório', error);
    }

    // Verifica importação pendente antes de limpar temporários abandonados,
    // para que um compartilhamento recebido nunca seja apagado.
    let pendingPath: string | null = null;
    try {
      const pending = await this.incomingShare.initialize();
      pendingPath = pending?.tempRelativePath ?? null;
    } catch (error) {
      console.error('[AudioLocal] Falha ao verificar importação pendente', error);
    }
    try {
      await this.repository.cleanupTempFiles(pendingPath ? [pendingPath] : []);
    } catch (error) {
      console.error('[AudioLocal] Falha na limpeza de temporários', error);
    }

    void App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        // Ao voltar ao primeiro plano, verifica importações da Share Extension.
        void this.incomingShare.checkOnResume();
      } else {
        // Sem reprodução nem gravação em segundo plano.
        this.player.pause();
        void this.recorder.handleAppBackground();
      }
    });
  }
}
