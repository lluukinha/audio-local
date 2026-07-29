import { inject, Injectable } from '@angular/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';

import { AUDIO_LOCAL_NATIVE } from '../native/audio-local-native';

export type AppDirectory = 'data' | 'cache';

/**
 * Encapsula o @capacitor/filesystem (e a consulta de espaço livre do plugin
 * local), expondo somente as operações usadas pelo aplicativo. Nenhuma outra
 * camada acessa o plugin de arquivos diretamente.
 */
@Injectable({ providedIn: 'root' })
export class FilesystemService {
  private readonly native = inject(AUDIO_LOCAL_NATIVE);

  async mkdir(path: string, directory: AppDirectory): Promise<void> {
    try {
      await Filesystem.mkdir({ path, directory: this.toDirectory(directory), recursive: true });
    } catch (error) {
      if (!this.isAlreadyExistsError(error)) {
        throw error;
      }
    }
  }

  async readTextFile(path: string, directory: AppDirectory): Promise<string> {
    const result = await Filesystem.readFile({
      path,
      directory: this.toDirectory(directory),
      encoding: Encoding.UTF8,
    });
    if (typeof result.data !== 'string') {
      return result.data.text();
    }
    return result.data;
  }

  async readFileAsBase64(path: string, directory: AppDirectory): Promise<string> {
    const result = await Filesystem.readFile({ path, directory: this.toDirectory(directory) });
    if (typeof result.data === 'string') {
      return result.data;
    }
    const buffer = await result.data.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  async writeTextFile(path: string, directory: AppDirectory, contents: string): Promise<void> {
    await Filesystem.writeFile({
      path,
      directory: this.toDirectory(directory),
      data: contents,
      encoding: Encoding.UTF8,
      recursive: true,
    });
  }

  async deleteFile(path: string, directory: AppDirectory): Promise<void> {
    await Filesystem.deleteFile({ path, directory: this.toDirectory(directory) });
  }

  async deleteFileIfExists(path: string, directory: AppDirectory): Promise<void> {
    try {
      await this.deleteFile(path, directory);
    } catch {
      // Arquivo inexistente: nada a remover.
    }
  }

  /** Lista os nomes dos arquivos (não diretórios) de um diretório. */
  async listFiles(path: string, directory: AppDirectory): Promise<string[]> {
    const result = await Filesystem.readdir({ path, directory: this.toDirectory(directory) });
    return result.files.filter((f) => f.type === 'file').map((f) => f.name);
  }

  async statSize(path: string, directory: AppDirectory): Promise<number> {
    const result = await Filesystem.stat({ path, directory: this.toDirectory(directory) });
    return result.size;
  }

  async exists(path: string, directory: AppDirectory): Promise<boolean> {
    try {
      await Filesystem.stat({ path, directory: this.toDirectory(directory) });
      return true;
    } catch {
      return false;
    }
  }

  async copy(
    from: string,
    fromDirectory: AppDirectory,
    to: string,
    toDirectory: AppDirectory,
  ): Promise<void> {
    await Filesystem.copy({
      from,
      directory: this.toDirectory(fromDirectory),
      to,
      toDirectory: this.toDirectory(toDirectory),
    });
  }

  async rename(
    from: string,
    fromDirectory: AppDirectory,
    to: string,
    toDirectory: AppDirectory,
  ): Promise<void> {
    await Filesystem.rename({
      from,
      directory: this.toDirectory(fromDirectory),
      to,
      toDirectory: this.toDirectory(toDirectory),
    });
  }

  async getUri(path: string, directory: AppDirectory): Promise<string> {
    const result = await Filesystem.getUri({ path, directory: this.toDirectory(directory) });
    return result.uri;
  }

  async getFreeDiskSpace(): Promise<number> {
    const result = await this.native.getFreeDiskSpace();
    return result.freeBytes;
  }

  private toDirectory(directory: AppDirectory): Directory {
    return directory === 'data' ? Directory.Data : Directory.Cache;
  }

  private isAlreadyExistsError(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    return message.toLowerCase().includes('exist');
  }
}
