import { computed, inject, Injectable, Signal, signal } from '@angular/core';

import { AudioError, AudioErrorCode } from '../errors/audio-error';
import { AttachedAudio, AudioItem } from '../models/audio-item.model';
import {
  AUDIO_LIBRARY_SCHEMA_VERSION,
  AudioLibraryIndex,
  createEmptyIndex,
  parseAudioLibraryIndex,
  sortByAddedAtDesc,
} from '../models/audio-library-index.model';
import { isSafeRelativePath } from '../../shared/utils/file-name.utils';
import { createUuid } from '../../shared/utils/uuid.util';
import { validateAudioName } from '../../shared/utils/name-validation';
import { FilesystemService } from './filesystem.service';

export const INDEX_PATH = 'audio-library/index.json';
export const BACKUP_PATH = 'audio-library/index.backup.json';
export const INDEX_TMP_PATH = 'audio-library/index.tmp.json';
export const CORRUPTED_INDEX_PATH = 'audio-library/index.corrupted.json';
export const ERROR_LOG_PATH = 'audio-library/error.log';
export const FILES_DIR = 'audio-library/files';
export const CACHE_INCOMING_DIR = 'incoming';
export const CACHE_RECORDINGS_DIR = 'recordings';

const EXTENSAO_SEGURA = /^[a-z0-9]{1,8}$/i;
const MARGEM_ESPACO_BYTES = 1024 * 1024;

type StoredFile = Pick<
  AudioItem,
  | 'originalFileName'
  | 'storedFileName'
  | 'relativePath'
  | 'mimeType'
  | 'extension'
  | 'sizeBytes'
  | 'durationMs'
>;

export interface ReconciliationReport {
  /** IDs de registros cujo arquivo físico não foi encontrado. */
  missingFiles: string[];
  /** Nomes de arquivos órfãos, sem registro no índice. */
  orphanFiles: string[];
}

/**
 * Fonte única dos metadados da biblioteca. Responsável por inicializar os
 * diretórios, ler/validar o index.json (com recuperação por backup), executar
 * o salvamento transacional com rollback e limpar arquivos temporários.
 */
@Injectable({ providedIn: 'root' })
export class AudioRepositoryService {
  private readonly fs = inject(FilesystemService);

  private readonly itemsSignal = signal<AudioItem[]>([]);
  private readonly loadErrorSignal = signal(false);
  private readonly reconciliationSignal = signal<ReconciliationReport>({
    missingFiles: [],
    orphanFiles: [],
  });

  /** Itens ordenados por data de adição, do mais recente para o mais antigo. */
  readonly items: Signal<AudioItem[]> = computed(() => sortByAddedAtDesc(this.itemsSignal()));
  readonly loadError = this.loadErrorSignal.asReadonly();
  readonly reconciliation = this.reconciliationSignal.asReadonly();

  private initPromise: Promise<void> | null = null;
  private savingInProgress = false;

  init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.doInit();
    }
    return this.initPromise;
  }

  async listItems(): Promise<AudioItem[]> {
    await this.init();
    return this.items();
  }

  getById(id: string): AudioItem | undefined {
    return this.itemsSignal().find((item) => item.id === id);
  }

  async findById(id: string): Promise<AudioItem | undefined> {
    await this.init();
    return this.getById(id);
  }

  async fileExists(item: AudioItem): Promise<boolean> {
    return this.fs.exists(item.relativePath, 'data');
  }

  async getFileUri(item: AudioItem): Promise<string> {
    return this.fs.getUri(item.relativePath, 'data');
  }

  async deleteTempFile(tempRelativePath: string): Promise<void> {
    if (isSafeRelativePath(tempRelativePath)) {
      await this.fs.deleteFileIfExists(tempRelativePath, 'cache');
    }
  }

  /**
   * Salvamento transacional: copia o temporário para um arquivo de preparação,
   * valida a cópia, move para o destino definitivo, grava um índice temporário
   * validado, preserva o backup e substitui o index.json. Em caso de falha,
   * remove tudo o que foi criado e relança um erro de domínio.
   */
  async saveAudio(input: { name: string; attached: AttachedAudio }): Promise<AudioItem> {
    await this.init();
    if (this.savingInProgress) {
      throw new AudioError('SAVE_FAILED', 'Salvamento já em andamento');
    }
    this.savingInProgress = true;
    try {
      return await this.saveAudioTransaction(input);
    } finally {
      this.savingInProgress = false;
    }
  }

  /**
   * Exclui um áudio: primeiro grava o índice sem o registro e só depois apaga
   * o arquivo, para que uma falha nunca deixe um registro sem áudio.
   */
  async deleteAudio(id: string): Promise<void> {
    await this.init();
    if (this.savingInProgress) {
      throw new AudioError('DELETE_FAILED', 'Outra gravação do índice em andamento');
    }
    const item = this.getById(id);
    if (!item) {
      throw new AudioError('AUDIO_NOT_FOUND');
    }
    this.savingInProgress = true;
    try {
      const newItems = this.itemsSignal().filter((existing) => existing.id !== id);
      try {
        await this.replaceIndex(newItems);
      } catch (error) {
        await this.fs.deleteFileIfExists(INDEX_TMP_PATH, 'data');
        throw new AudioError('DELETE_FAILED', error);
      }
      this.itemsSignal.set(newItems);

      await this.removeUnreferencedFile(item);
    } finally {
      this.savingInProgress = false;
    }
  }

  /** Altera só o nome exibido; o arquivo interno (UUID) permanece o mesmo. */
  async renameAudio(id: string, name: string): Promise<AudioItem> {
    await this.init();
    const validation = validateAudioName(name);
    if (!validation.valid) {
      throw new AudioError(validation.error === 'muito-longo' ? 'NAME_TOO_LONG' : 'NAME_REQUIRED');
    }
    if (this.savingInProgress) {
      throw new AudioError('RENAME_FAILED', 'Outra gravação do índice em andamento');
    }
    const item = this.getById(id);
    if (!item) {
      throw new AudioError('AUDIO_NOT_FOUND');
    }
    return this.updateItem({ ...item, name: validation.value }, 'RENAME_FAILED');
  }

  /**
   * Troca o arquivo de um áudio existente, mantendo nome, data e origem. O arquivo
   * antigo só é apagado depois que o índice já aponta para o novo.
   */
  async replaceAudioFile(id: string, attached: AttachedAudio): Promise<AudioItem> {
    await this.init();
    if (this.savingInProgress) {
      throw new AudioError('SAVE_FAILED', 'Outra gravação do índice em andamento');
    }
    const previous = this.getById(id);
    if (!previous) {
      throw new AudioError('AUDIO_NOT_FOUND');
    }
    this.savingInProgress = true;
    try {
      const replaced = await this.withStoredFile(attached, async (_uuid, stored) => {
        // A transcrição era do áudio anterior, então não acompanha o novo arquivo.
        const item: AudioItem = {
          id,
          name: previous.name,
          ...stored,
          addedAt: previous.addedAt,
          source: previous.source,
        };
        const newItems = this.itemsSignal().map((existing) => (existing.id === id ? item : existing));
        await this.replaceIndex(newItems);
        this.itemsSignal.set(newItems);
        return item;
      });
      await this.removeUnreferencedFile(previous);
      return replaced;
    } finally {
      this.savingInProgress = false;
    }
  }

  /** Grava (ou substitui) o texto transcrito de um áudio. */
  async saveTranscription(id: string, transcription: string): Promise<AudioItem> {
    await this.init();
    // Espera em vez de falhar: a transcrição pode ter levado minutos.
    while (this.savingInProgress) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const item = this.getById(id);
    if (!item) {
      throw new AudioError('AUDIO_NOT_FOUND');
    }
    return this.updateItem({ ...item, transcription }, 'TRANSCRIPTION_FAILED');
  }

  /** Remove temporários abandonados de cache/incoming e cache/recordings. */
  async cleanupTempFiles(excludeRelativePaths: readonly string[] = []): Promise<void> {
    const excluded = new Set(excludeRelativePaths);
    for (const dir of [CACHE_INCOMING_DIR, CACHE_RECORDINGS_DIR]) {
      let names: string[];
      try {
        names = await this.fs.listFiles(dir, 'cache');
      } catch {
        continue;
      }
      for (const name of names) {
        const relativePath = `${dir}/${name}`;
        if (!excluded.has(relativePath)) {
          await this.fs.deleteFileIfExists(relativePath, 'cache');
        }
      }
    }
  }

  private async doInit(): Promise<void> {
    await this.fs.mkdir(FILES_DIR, 'data');
    await this.fs.mkdir(CACHE_INCOMING_DIR, 'cache');
    await this.fs.mkdir(CACHE_RECORDINGS_DIR, 'cache');
    const index = await this.loadIndexWithRecovery();
    this.itemsSignal.set(index.items);
    await this.reconcile(index);
  }

  private async loadIndexWithRecovery(): Promise<AudioLibraryIndex> {
    const main = await this.tryReadIndex(INDEX_PATH);
    if (main) {
      return main;
    }

    const mainExists = await this.fs.exists(INDEX_PATH, 'data');
    const backup = await this.tryReadIndex(BACKUP_PATH);

    if (!mainExists) {
      if (backup) {
        // index.json sumiu, mas há backup válido: restaura.
        await this.fs.writeTextFile(INDEX_PATH, 'data', JSON.stringify(backup));
        return backup;
      }
      // Primeira execução.
      return createEmptyIndex();
    }

    if (backup) {
      // index.json corrompido: preserva o corrompido e restaura o backup.
      await this.preserveCorruptedIndex();
      await this.fs.writeTextFile(INDEX_PATH, 'data', JSON.stringify(backup));
      await this.logLocalError('index.json inválido; recuperado por index.backup.json');
      return backup;
    }

    // Ambos inválidos: não apaga nenhum áudio; preserva o índice corrompido.
    await this.preserveCorruptedIndex();
    await this.logLocalError('index.json e index.backup.json inválidos; áudios preservados');
    this.loadErrorSignal.set(true);
    return createEmptyIndex();
  }

  private async tryReadIndex(path: string): Promise<AudioLibraryIndex | null> {
    try {
      const raw = await this.fs.readTextFile(path, 'data');
      return parseAudioLibraryIndex(raw);
    } catch {
      return null;
    }
  }

  private async preserveCorruptedIndex(): Promise<void> {
    try {
      await this.fs.deleteFileIfExists(CORRUPTED_INDEX_PATH, 'data');
      await this.fs.rename(INDEX_PATH, 'data', CORRUPTED_INDEX_PATH, 'data');
    } catch {
      // Se não for possível preservar, o arquivo permanece onde está.
    }
  }

  private async logLocalError(message: string): Promise<void> {
    console.error(`[AudioLocal] ${message}`);
    try {
      let existing = '';
      try {
        existing = await this.fs.readTextFile(ERROR_LOG_PATH, 'data');
      } catch {
        existing = '';
      }
      const line = `${new Date().toISOString()} ${message}\n`;
      await this.fs.writeTextFile(ERROR_LOG_PATH, 'data', `${existing}${line}`.slice(-20_000));
    } catch {
      // Log local é melhor esforço; nunca derruba o app.
    }
  }

  /** Identifica registros sem arquivo e arquivos órfãos. Não apaga nada. */
  private async reconcile(index: AudioLibraryIndex): Promise<void> {
    const missingFiles: string[] = [];
    for (const item of index.items) {
      const ok = await this.fs.exists(item.relativePath, 'data');
      if (!ok) {
        missingFiles.push(item.id);
      }
    }
    let orphanFiles: string[] = [];
    try {
      const known = new Set(index.items.map((item) => item.storedFileName));
      const names = await this.fs.listFiles(FILES_DIR, 'data');
      orphanFiles = names.filter((name) => !known.has(name) && !name.startsWith('.tmp-'));
    } catch {
      orphanFiles = [];
    }
    if (missingFiles.length > 0 || orphanFiles.length > 0) {
      console.warn('[AudioLocal] Reconciliação:', { missingFiles, orphanFiles });
    }
    this.reconciliationSignal.set({ missingFiles, orphanFiles });
  }

  private async saveAudioTransaction(input: {
    name: string;
    attached: AttachedAudio;
  }): Promise<AudioItem> {
    const validation = validateAudioName(input.name);
    if (!validation.valid) {
      throw new AudioError(validation.error === 'muito-longo' ? 'NAME_TOO_LONG' : 'NAME_REQUIRED');
    }
    return this.withStoredFile(input.attached, async (id, stored) => {
      const item: AudioItem = {
        id,
        name: validation.value,
        ...stored,
        addedAt: new Date().toISOString(),
        source: input.attached.source,
      };
      const newItems = [...this.itemsSignal(), item];
      await this.replaceIndex(newItems);
      this.itemsSignal.set(newItems);
      return item;
    });
  }

  /**
   * Copia o temporário para a biblioteca com um UUID novo e chama `commit`, que deve
   * gravar o índice. Se algo falhar, remove o que foi criado e lança um erro de domínio.
   */
  private async withStoredFile(
    attached: AttachedAudio,
    commit: (uuid: string, stored: StoredFile) => Promise<AudioItem>,
  ): Promise<AudioItem> {
    if (!isSafeRelativePath(attached.tempRelativePath) || !EXTENSAO_SEGURA.test(attached.extension)) {
      throw new AudioError('INVALID_AUDIO');
    }

    let tempSize: number;
    try {
      tempSize = await this.fs.statSize(attached.tempRelativePath, 'cache');
    } catch (error) {
      throw new AudioError('FILE_NOT_FOUND', error);
    }
    if (tempSize <= 0) {
      throw new AudioError('READ_FAILED');
    }

    try {
      const freeBytes = await this.fs.getFreeDiskSpace();
      if (freeBytes < tempSize + MARGEM_ESPACO_BYTES) {
        throw new AudioError('NO_SPACE');
      }
    } catch (error) {
      if (error instanceof AudioError) {
        throw error;
      }
      // Consulta de espaço indisponível: segue e trata falha de escrita adiante.
    }

    const uuid = createUuid();
    const extension = attached.extension.toLowerCase();
    const storedFileName = `${uuid}.${extension}`;
    const stagingPath = `${FILES_DIR}/.tmp-${storedFileName}`;
    const finalPath = `${FILES_DIR}/${storedFileName}`;

    let stagingCreated = false;
    let finalCreated = false;

    try {
      await this.fs.copy(attached.tempRelativePath, 'cache', stagingPath, 'data');
      stagingCreated = true;
      const stagedSize = await this.fs.statSize(stagingPath, 'data');
      if (stagedSize !== tempSize) {
        throw new AudioError('SAVE_FAILED', 'Cópia incompleta');
      }

      await this.fs.rename(stagingPath, 'data', finalPath, 'data');
      stagingCreated = false;
      finalCreated = true;

      const stored: StoredFile = {
        originalFileName: attached.originalFileName,
        storedFileName,
        relativePath: finalPath,
        mimeType: attached.mimeType,
        extension,
        sizeBytes: stagedSize,
      };
      if (attached.durationMs !== null && Number.isFinite(attached.durationMs)) {
        stored.durationMs = Math.round(attached.durationMs);
      }

      const item = await commit(uuid, stored);
      await this.fs.deleteFileIfExists(attached.tempRelativePath, 'cache');
      return item;
    } catch (error) {
      if (stagingCreated) {
        await this.fs.deleteFileIfExists(stagingPath, 'data');
      }
      if (finalCreated) {
        await this.fs.deleteFileIfExists(finalPath, 'data');
      }
      await this.fs.deleteFileIfExists(INDEX_TMP_PATH, 'data');
      if (error instanceof AudioError) {
        throw error;
      }
      throw new AudioError(this.isNoSpaceError(error) ? 'NO_SPACE' : 'SAVE_FAILED', error);
    }
  }

  /**
   * Apaga um arquivo que o índice atual já não cita. O backup também deixa de citá-lo,
   * para que uma recuperação futura não traga de volta um registro sem arquivo.
   */
  private async removeUnreferencedFile(item: AudioItem): Promise<void> {
    if (isSafeRelativePath(item.relativePath)) {
      await this.fs.deleteFileIfExists(item.relativePath, 'data');
      if (await this.fs.exists(item.relativePath, 'data')) {
        await this.logLocalError(`arquivo antigo do áudio ${item.id} não pôde ser apagado`);
      }
    }
    try {
      await this.fs.writeTextFile(BACKUP_PATH, 'data', this.serializeIndex(this.itemsSignal()));
    } catch {
      await this.logLocalError('backup do índice não atualizado após remover arquivo');
    }
  }

  private async updateItem(updated: AudioItem, errorCode: AudioErrorCode): Promise<AudioItem> {
    this.savingInProgress = true;
    try {
      const newItems = this.itemsSignal().map((existing) =>
        existing.id === updated.id ? updated : existing,
      );
      await this.replaceIndex(newItems);
      this.itemsSignal.set(newItems);
      return updated;
    } catch (error) {
      await this.fs.deleteFileIfExists(INDEX_TMP_PATH, 'data');
      throw new AudioError(this.isNoSpaceError(error) ? 'NO_SPACE' : errorCode, error);
    } finally {
      this.savingInProgress = false;
    }
  }

  /** Grava e valida o índice temporário, preserva o backup e troca o index.json. */
  private async replaceIndex(newItems: AudioItem[]): Promise<void> {
    await this.fs.writeTextFile(INDEX_TMP_PATH, 'data', this.serializeIndex(newItems));
    if (!parseAudioLibraryIndex(await this.fs.readTextFile(INDEX_TMP_PATH, 'data'))) {
      throw new Error('Índice temporário inválido');
    }
    await this.fs.writeTextFile(BACKUP_PATH, 'data', this.serializeIndex(this.itemsSignal()));
    await this.fs.deleteFileIfExists(INDEX_PATH, 'data');
    await this.fs.rename(INDEX_TMP_PATH, 'data', INDEX_PATH, 'data');
  }

  private serializeIndex(items: AudioItem[]): string {
    const index: AudioLibraryIndex = { schemaVersion: AUDIO_LIBRARY_SCHEMA_VERSION, items };
    return JSON.stringify(index);
  }

  private isNoSpaceError(error: unknown): boolean {
    const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
    return (
      message.includes('enospc') ||
      message.includes('no space') ||
      message.includes('quota') ||
      message.includes('espaço')
    );
  }
}
