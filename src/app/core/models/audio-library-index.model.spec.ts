import { AudioItem } from './audio-item.model';
import { parseAudioLibraryIndex, sortByAddedAtDesc } from './audio-library-index.model';

function buildItem(overrides: Partial<AudioItem> = {}): AudioItem {
  return {
    id: '4bf3a1de-0000-4000-8000-000000000001',
    name: 'Áudio de teste',
    originalFileName: 'teste.mp3',
    storedFileName: '4bf3a1de-0000-4000-8000-000000000001.mp3',
    relativePath: 'audio-library/files/4bf3a1de-0000-4000-8000-000000000001.mp3',
    mimeType: 'audio/mpeg',
    extension: 'mp3',
    sizeBytes: 1024,
    durationMs: 2000,
    addedAt: '2026-07-18T12:00:00.000Z',
    source: 'file-picker',
    ...overrides,
  };
}

describe('parseAudioLibraryIndex', () => {
  it('aceita um índice válido', () => {
    const raw = JSON.stringify({ schemaVersion: 1, items: [buildItem()] });
    const parsed = parseAudioLibraryIndex(raw);
    expect(parsed).not.toBeNull();
    expect(parsed?.items.length).toBe(1);
  });

  it('aceita um índice vazio', () => {
    expect(parseAudioLibraryIndex('{"schemaVersion":1,"items":[]}')).not.toBeNull();
  });

  it('rejeita JSON corrompido', () => {
    expect(parseAudioLibraryIndex('{"schemaVersion":1,"items":[')).toBeNull();
    expect(parseAudioLibraryIndex('não é json')).toBeNull();
  });

  it('rejeita versão de esquema desconhecida', () => {
    expect(parseAudioLibraryIndex('{"schemaVersion":2,"items":[]}')).toBeNull();
  });

  it('rejeita itens fora do esquema', () => {
    const semId = JSON.stringify({ schemaVersion: 1, items: [{ name: 'x' }] });
    expect(parseAudioLibraryIndex(semId)).toBeNull();

    const dataInvalida = JSON.stringify({
      schemaVersion: 1,
      items: [buildItem({ addedAt: 'ontem' })],
    });
    expect(parseAudioLibraryIndex(dataInvalida)).toBeNull();

    const origemInvalida = JSON.stringify({
      schemaVersion: 1,
      items: [buildItem({ source: 'nuvem' as AudioItem['source'] })],
    });
    expect(parseAudioLibraryIndex(origemInvalida)).toBeNull();
  });

  it('aceita índices de versões que ainda gravavam a transcrição', () => {
    const antigo = { ...buildItem(), transcription: 'Oi, vó.' };
    const raw = JSON.stringify({ schemaVersion: 1, items: [antigo] });
    expect(parseAudioLibraryIndex(raw)?.items.length).toBe(1);
  });

  it('aceita item sem duração (campo opcional)', () => {
    const item = buildItem();
    delete item.durationMs;
    const raw = JSON.stringify({ schemaVersion: 1, items: [item] });
    expect(parseAudioLibraryIndex(raw)).not.toBeNull();
  });
});

describe('sortByAddedAtDesc', () => {
  it('ordena do mais recente para o mais antigo', () => {
    const antigo = buildItem({ id: 'a', addedAt: '2026-01-01T00:00:00.000Z' });
    const recente = buildItem({ id: 'b', addedAt: '2026-07-18T00:00:00.000Z' });
    const meio = buildItem({ id: 'c', addedAt: '2026-03-10T00:00:00.000Z' });

    const sorted = sortByAddedAtDesc([antigo, recente, meio]);
    expect(sorted.map((i) => i.id)).toEqual(['b', 'c', 'a']);
  });

  it('não modifica o array original', () => {
    const antigo = buildItem({ id: 'a', addedAt: '2026-01-01T00:00:00.000Z' });
    const recente = buildItem({ id: 'b', addedAt: '2026-07-18T00:00:00.000Z' });
    const original = [antigo, recente];
    sortByAddedAtDesc(original);
    expect(original[0].id).toBe('a');
  });
});
