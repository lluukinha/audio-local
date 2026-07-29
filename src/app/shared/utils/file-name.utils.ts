/**
 * Utilitários de nomes de arquivo: sanitização para exportação,
 * extração de extensão e validação de caminhos relativos seguros.
 * O nome digitado pelo usuário nunca define o caminho interno de armazenamento.
 */

const EXTENSOES_DE_AUDIO: readonly string[] = [
  'mp3',
  'm4a',
  'aac',
  'wav',
  'ogg',
  'oga',
  'opus',
  'flac',
  'webm',
  'amr',
  '3gp',
  'caf',
  'aiff',
  'aif',
  'wma',
  'mp4',
];

const MIME_PARA_EXTENSAO: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
  'audio/webm': 'webm',
  'audio/amr': 'amr',
  'audio/3gpp': '3gp',
  'audio/x-caf': 'caf',
  'audio/aiff': 'aiff',
  'audio/x-aiff': 'aiff',
};

const EXTENSAO_PARA_MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/opus',
  flac: 'audio/flac',
  webm: 'audio/webm',
  amr: 'audio/amr',
  '3gp': 'audio/3gpp',
  caf: 'audio/x-caf',
  aiff: 'audio/aiff',
  aif: 'audio/aiff',
  wma: 'audio/x-ms-wma',
};

/** Caracteres proibidos em nomes de arquivo exportados. */
const CARACTERES_RESERVADOS = new Set(['<', '>', ':', '"', '|', '?', '*', '/', '\\']);

export function getExtension(fileName: string): string {
  const clean = fileName.trim();
  const dot = clean.lastIndexOf('.');
  if (dot <= 0 || dot === clean.length - 1) {
    return '';
  }
  return clean.slice(dot + 1).toLowerCase();
}

export function stripExtension(fileName: string): string {
  const clean = fileName.trim();
  const dot = clean.lastIndexOf('.');
  if (dot <= 0) {
    return clean;
  }
  return clean.slice(0, dot);
}

export function isAudioExtension(extension: string): boolean {
  return EXTENSOES_DE_AUDIO.includes(extension.toLowerCase());
}

export function isAudioMimeType(mimeType: string): boolean {
  return mimeType.toLowerCase().startsWith('audio/');
}

/**
 * Resolve a extensão interna do arquivo: preserva a original quando é uma
 * extensão de áudio conhecida; caso contrário, deriva do MIME type.
 * Retorna null quando não é possível confirmar que o conteúdo é áudio.
 */
export function resolveAudioExtension(originalFileName: string, mimeType: string): string | null {
  const fromName = getExtension(originalFileName);
  if (isAudioExtension(fromName)) {
    return fromName === 'mp4' ? 'm4a' : fromName;
  }
  const fromMime = MIME_PARA_EXTENSAO[mimeType.toLowerCase()];
  if (fromMime) {
    return fromMime;
  }
  return null;
}

/** MIME type coerente com a extensão, usado como reserva quando o sistema não informa. */
export function mimeTypeForExtension(extension: string): string {
  return EXTENSAO_PARA_MIME[extension.toLowerCase()] ?? 'audio/*';
}

/**
 * Sanitiza o nome usado em exportações: remove separadores de caminho,
 * caracteres reservados, caracteres de controle e sequências de path
 * traversal, limitando a 100 caracteres.
 */
export function sanitizeExportFileName(rawName: string): string {
  const semTraversal = rawName.split('..').join(' ');
  const filtrado = Array.from(semTraversal)
    .map((ch) => {
      if (ch === '/' || ch === '\\') {
        return ' ';
      }
      if (CARACTERES_RESERVADOS.has(ch) || ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127) {
        return '';
      }
      return ch;
    })
    .join('');
  const sanitized = filtrado
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 100)
    .trim();
  return sanitized.length > 0 ? sanitized : 'audio';
}

/**
 * Confere se um caminho relativo é seguro para uso dentro do sandbox:
 * sem path traversal, sem raiz absoluta e sem separadores anômalos.
 */
export function isSafeRelativePath(relativePath: string): boolean {
  if (relativePath.length === 0) {
    return false;
  }
  if (relativePath.startsWith('/') || relativePath.includes('\\') || relativePath.includes(':')) {
    return false;
  }
  const segments = relativePath.split('/');
  return segments.every((segment) => segment.length > 0 && segment !== '.' && segment !== '..');
}
