import { AudioItem, isAudioItem } from './audio-item.model';

export const AUDIO_LIBRARY_SCHEMA_VERSION = 1;

export interface AudioLibraryIndex {
  schemaVersion: typeof AUDIO_LIBRARY_SCHEMA_VERSION;
  items: AudioItem[];
}

export function createEmptyIndex(): AudioLibraryIndex {
  return { schemaVersion: AUDIO_LIBRARY_SCHEMA_VERSION, items: [] };
}

/**
 * Valida o conteúdo bruto do index.json. Retorna null quando o JSON
 * está corrompido ou fora do esquema, para acionar a recuperação por backup.
 */
export function parseAudioLibraryIndex(rawJson: string): AudioLibraryIndex | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }
  const candidate = parsed as Record<string, unknown>;
  if (candidate['schemaVersion'] !== AUDIO_LIBRARY_SCHEMA_VERSION) {
    return null;
  }
  const items = candidate['items'];
  if (!Array.isArray(items) || !items.every(isAudioItem)) {
    return null;
  }
  return { schemaVersion: AUDIO_LIBRARY_SCHEMA_VERSION, items: items as AudioItem[] };
}

/** Ordena por data de adição, do mais recente para o mais antigo. */
export function sortByAddedAtDesc(items: readonly AudioItem[]): AudioItem[] {
  return [...items].sort((a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt));
}
