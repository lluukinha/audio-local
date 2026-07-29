import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';

import { MENSAGENS } from '../i18n/mensagens';
import { AttachedAudio } from '../models/audio-item.model';
import { AUDIO_LOCAL_NATIVE } from '../native/audio-local-native';
import type { PendingImportResult } from '../native/audio-local-native.definitions';
import { normalizeTempAudioFile } from './audio-file-picker.service';
import { FeedbackService } from './feedback.service';
import { FilesystemService } from './filesystem.service';

/**
 * Recebe áudios compartilhados por outros aplicativos (Android intent /
 * iOS Share Extension), normaliza os dados, evita processamento duplicado
 * e entrega o arquivo à tela de cadastro. Funciona em inicialização fria,
 * com o app aberto e ao retornar do segundo plano.
 */
@Injectable({ providedIn: 'root' })
export class IncomingShareService {
  private readonly native = inject(AUDIO_LOCAL_NATIVE);
  private readonly router = inject(Router);
  private readonly feedback = inject(FeedbackService);
  private readonly fs = inject(FilesystemService);

  private readonly pendingSignal = signal<AttachedAudio | null>(null);
  /** Anexo pendente aguardando a tela de cadastro. */
  readonly pending = this.pendingSignal.asReadonly();

  private readonly processedImportIds = new Set<string>();
  private listenerRegistered = false;
  private checking = false;

  /** Chamado uma vez na inicialização do app. Retorna a importação pendente, se houver. */
  async initialize(): Promise<AttachedAudio | null> {
    this.registerListener();
    return this.checkPending(true);
  }

  /** Chamado quando o app volta ao primeiro plano. */
  async checkOnResume(): Promise<void> {
    await this.checkPending(true);
  }

  /** A tela de cadastro consome o anexo pendente (e limpa o sinal). */
  consumePending(): AttachedAudio | null {
    const pending = this.pendingSignal();
    this.pendingSignal.set(null);
    return pending;
  }

  private registerListener(): void {
    if (this.listenerRegistered) {
      return;
    }
    this.listenerRegistered = true;
    void this.native.addListener('pendingImport', () => {
      void this.checkPending(true);
    });
  }

  private async checkPending(navigate: boolean): Promise<AttachedAudio | null> {
    if (this.checking) {
      return null;
    }
    this.checking = true;
    try {
      let result: PendingImportResult;
      try {
        result = await this.native.getPendingImport();
      } catch {
        return null;
      }
      if (result.status === 'none') {
        return null;
      }

      const importId = result.importId ?? '';
      if (importId.length > 0) {
        if (this.processedImportIds.has(importId)) {
          return null;
        }
        this.processedImportIds.add(importId);
        try {
          await this.native.consumePendingImport({ importId });
        } catch {
          // O manifesto já foi consumido em outra passagem.
        }
      }

      if (result.status === 'multiple-files') {
        await this.feedback.error(MENSAGENS.apenasUmAudio);
        return null;
      }
      if (result.status === 'invalid' || !result.file) {
        await this.feedback.error(MENSAGENS.arquivoInvalido);
        return null;
      }

      let attached: AttachedAudio;
      try {
        attached = normalizeTempAudioFile(result.file, 'external-share');
      } catch {
        await this.fs.deleteFileIfExists(result.file.relativePath, 'cache');
        await this.feedback.error(MENSAGENS.arquivoInvalido);
        return null;
      }

      this.pendingSignal.set(attached);
      if (navigate) {
        await this.router.navigateByUrl('/audios/novo');
      }
      return attached;
    } finally {
      this.checking = false;
    }
  }
}
