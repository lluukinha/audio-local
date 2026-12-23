export type AudioSource = 'recording' | 'file-picker' | 'external-share';

export interface AudioItem {
  id: string;
  name: string;
  originalFileName: string;
  storedFileName: string;
  relativePath: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  durationMs?: number;
  addedAt: string;
  source: AudioSource;
  /** Texto gerado no aparelho, quando o usuário pede a transcrição. */
  transcription?: string;
}

/**
 * Arquivo de áudio anexado na tela de cadastro, ainda não persistido.
 * O caminho é sempre relativo ao diretório de cache privado do app.
 */
export interface AttachedAudio {
  tempRelativePath: string;
  originalFileName: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  durationMs: number | null;
  source: AudioSource;
}

const AUDIO_SOURCES: readonly string[] = ['recording', 'file-picker', 'external-share'];

export function isAudioSource(value: unknown): value is AudioSource {
  return typeof value === 'string' && AUDIO_SOURCES.includes(value);
}

export function isAudioItem(value: unknown): value is AudioItem {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const item = value as Record<string, unknown>;
  return (
    typeof item['id'] === 'string' &&
    item['id'].length > 0 &&
    typeof item['name'] === 'string' &&
    typeof item['originalFileName'] === 'string' &&
    typeof item['storedFileName'] === 'string' &&
    typeof item['relativePath'] === 'string' &&
    item['relativePath'].length > 0 &&
    typeof item['mimeType'] === 'string' &&
    typeof item['extension'] === 'string' &&
    typeof item['sizeBytes'] === 'number' &&
    Number.isFinite(item['sizeBytes']) &&
    (item['durationMs'] === undefined ||
      (typeof item['durationMs'] === 'number' && Number.isFinite(item['durationMs']))) &&
    typeof item['addedAt'] === 'string' &&
    !Number.isNaN(Date.parse(item['addedAt'])) &&
    isAudioSource(item['source']) &&
    (item['transcription'] === undefined || typeof item['transcription'] === 'string')
  );
}
