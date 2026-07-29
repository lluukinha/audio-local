import type { AppDirectory } from '../core/services/filesystem.service';

interface FailureRule {
  method: string;
  pathIncludes: string;
}

/**
 * Implementação em memória da superfície pública do FilesystemService,
 * com injeção de falhas para testar rollback e recuperação.
 */
export class FakeFilesystemService {
  readonly files = new Map<string, string>();
  freeBytes = Number.MAX_SAFE_INTEGER;
  private readonly failures: FailureRule[] = [];

  failOn(method: string, pathIncludes: string): void {
    this.failures.push({ method, pathIncludes });
  }

  seed(directory: AppDirectory, path: string, contents: string): void {
    this.files.set(this.key(directory, path), contents);
  }

  has(directory: AppDirectory, path: string): boolean {
    return this.files.has(this.key(directory, path));
  }

  read(directory: AppDirectory, path: string): string | undefined {
    return this.files.get(this.key(directory, path));
  }

  async mkdir(_path: string, _directory: AppDirectory): Promise<void> {
    return Promise.resolve();
  }

  async readTextFile(path: string, directory: AppDirectory): Promise<string> {
    this.maybeFail('readTextFile', path);
    const contents = this.files.get(this.key(directory, path));
    if (contents === undefined) {
      throw new Error(`File does not exist: ${path}`);
    }
    return contents;
  }

  async readFileAsBase64(path: string, directory: AppDirectory): Promise<string> {
    const contents = await this.readTextFile(path, directory);
    return btoa(contents);
  }

  async writeTextFile(path: string, directory: AppDirectory, contents: string): Promise<void> {
    this.maybeFail('writeTextFile', path);
    this.files.set(this.key(directory, path), contents);
  }

  async deleteFile(path: string, directory: AppDirectory): Promise<void> {
    this.maybeFail('deleteFile', path);
    if (!this.files.delete(this.key(directory, path))) {
      throw new Error(`File does not exist: ${path}`);
    }
  }

  async deleteFileIfExists(path: string, directory: AppDirectory): Promise<void> {
    this.files.delete(this.key(directory, path));
  }

  async listFiles(path: string, directory: AppDirectory): Promise<string[]> {
    this.maybeFail('listFiles', path);
    const prefix = `${this.key(directory, path)}/`;
    const names: string[] = [];
    for (const key of this.files.keys()) {
      if (key.startsWith(prefix)) {
        const rest = key.slice(prefix.length);
        if (!rest.includes('/')) {
          names.push(rest);
        }
      }
    }
    return names;
  }

  async statSize(path: string, directory: AppDirectory): Promise<number> {
    this.maybeFail('statSize', path);
    const contents = this.files.get(this.key(directory, path));
    if (contents === undefined) {
      throw new Error(`File does not exist: ${path}`);
    }
    return contents.length;
  }

  async exists(path: string, directory: AppDirectory): Promise<boolean> {
    return this.files.has(this.key(directory, path));
  }

  async copy(
    from: string,
    fromDirectory: AppDirectory,
    to: string,
    toDirectory: AppDirectory,
  ): Promise<void> {
    this.maybeFail('copy', to);
    const contents = this.files.get(this.key(fromDirectory, from));
    if (contents === undefined) {
      throw new Error(`File does not exist: ${from}`);
    }
    this.files.set(this.key(toDirectory, to), contents);
  }

  async rename(
    from: string,
    fromDirectory: AppDirectory,
    to: string,
    toDirectory: AppDirectory,
  ): Promise<void> {
    this.maybeFail('rename', to);
    const contents = this.files.get(this.key(fromDirectory, from));
    if (contents === undefined) {
      throw new Error(`File does not exist: ${from}`);
    }
    this.files.delete(this.key(fromDirectory, from));
    this.files.set(this.key(toDirectory, to), contents);
  }

  async getUri(path: string, directory: AppDirectory): Promise<string> {
    return `fake://${directory}/${path}`;
  }

  async getFreeDiskSpace(): Promise<number> {
    return this.freeBytes;
  }

  private key(directory: AppDirectory, path: string): string {
    return `${directory}:${path}`;
  }

  private maybeFail(method: string, path: string): void {
    for (const rule of this.failures) {
      if (rule.method === method && path.includes(rule.pathIncludes)) {
        throw new Error(`Falha simulada em ${method} (${path})`);
      }
    }
  }
}
