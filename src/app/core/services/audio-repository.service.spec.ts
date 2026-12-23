import { TestBed } from '@angular/core/testing';

import { AudioError } from '../errors/audio-error';
import { MENSAGENS } from '../i18n/mensagens';
import { AttachedAudio, AudioItem } from '../models/audio-item.model';
import { FakeFilesystemService } from '../../testing/fake-filesystem.service';
import {
  AudioRepositoryService,
  BACKUP_PATH,
  FILES_DIR,
  INDEX_PATH,
  INDEX_TMP_PATH,
} from './audio-repository.service';
import { FilesystemService } from './filesystem.service';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function buildAttached(overrides: Partial<AttachedAudio> = {}): AttachedAudio {
  return {
    tempRelativePath: 'incoming/temp-1.mp3',
    originalFileName: 'mensagem.mp3',
    mimeType: 'audio/mpeg',
    extension: 'mp3',
    sizeBytes: 11,
    durationMs: 2500,
    source: 'file-picker',
    ...overrides,
  };
}

function buildStoredItem(overrides: Partial<AudioItem> = {}): AudioItem {
  const id = overrides.id ?? '4bf3a1de-0000-4000-8000-000000000001';
  return {
    id,
    name: 'Existente',
    originalFileName: 'existente.mp3',
    storedFileName: `${id}.mp3`,
    relativePath: `${FILES_DIR}/${id}.mp3`,
    mimeType: 'audio/mpeg',
    extension: 'mp3',
    sizeBytes: 4,
    addedAt: '2026-01-01T00:00:00.000Z',
    source: 'recording',
    ...overrides,
  };
}

describe('AudioRepositoryService', () => {
  let fake: FakeFilesystemService;
  let repository: AudioRepositoryService;

  beforeEach(() => {
    fake = new FakeFilesystemService();
    TestBed.configureTestingModule({
      providers: [{ provide: FilesystemService, useValue: fake }],
    });
    repository = TestBed.inject(AudioRepositoryService);
  });

  function novaInstancia(): AudioRepositoryService {
    return TestBed.runInInjectionContext(() => new AudioRepositoryService());
  }

  it('inicializa com índice vazio na primeira execução', async () => {
    await repository.init();
    expect(repository.items()).toEqual([]);
    expect(repository.loadError()).toBeFalse();
  });

  it('lê um índice existente na inicialização', async () => {
    const item = buildStoredItem();
    fake.seed('data', INDEX_PATH, JSON.stringify({ schemaVersion: 1, items: [item] }));
    fake.seed('data', item.relativePath, 'dado');

    await repository.init();
    expect(repository.items().length).toBe(1);
    expect(repository.getById(item.id)?.name).toBe('Existente');
  });

  describe('salvamento', () => {
    beforeEach(() => {
      fake.seed('cache', 'incoming/temp-1.mp3', 'conteudo-11b');
    });

    it('salva um áudio, escreve o índice e remove o temporário', async () => {
      const salvo = await repository.saveAudio({ name: '  Recado  ', attached: buildAttached() });

      expect(salvo.name).toBe('Recado');
      expect(salvo.id).toMatch(UUID_V4);
      expect(salvo.addedAt).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);

      // Arquivo definitivo criado e índice persistido.
      expect(fake.has('data', salvo.relativePath)).toBeTrue();
      const indexRaw = fake.read('data', INDEX_PATH) ?? '';
      expect(JSON.parse(indexRaw).items.length).toBe(1);

      // Temporário removido após o salvamento.
      expect(fake.has('cache', 'incoming/temp-1.mp3')).toBeFalse();
    });

    it('usa UUID como nome interno, nunca o nome digitado pelo usuário', async () => {
      const salvo = await repository.saveAudio({
        name: '../perigoso/nome',
        attached: buildAttached(),
      });
      expect(salvo.storedFileName).toMatch(/^[0-9a-f-]{36}\.mp3$/);
      expect(salvo.relativePath).toBe(`${FILES_DIR}/${salvo.storedFileName}`);
      expect(salvo.relativePath).not.toContain('perigoso');
    });

    it('persiste os metadados entre "reinicializações"', async () => {
      const salvo = await repository.saveAudio({ name: 'Persistente', attached: buildAttached() });

      const reiniciado = novaInstancia();
      await reiniciado.init();
      expect(reiniciado.getById(salvo.id)?.name).toBe('Persistente');
    });

    it('mantém o backup como último índice válido anterior', async () => {
      await repository.saveAudio({ name: 'Primeiro', attached: buildAttached() });
      expect(JSON.parse(fake.read('data', BACKUP_PATH) ?? '').items.length).toBe(0);

      fake.seed('cache', 'incoming/temp-2.mp3', 'outro-conteudo');
      await repository.saveAudio({
        name: 'Segundo',
        attached: buildAttached({ tempRelativePath: 'incoming/temp-2.mp3', sizeBytes: 14 }),
      });
      expect(JSON.parse(fake.read('data', BACKUP_PATH) ?? '').items.length).toBe(1);
    });

    it('rejeita nome inválido', async () => {
      await expectAsync(
        repository.saveAudio({ name: '   ', attached: buildAttached() }),
      ).toBeRejectedWithError(AudioError);
    });

    it('rejeita temporário inexistente com FILE_NOT_FOUND', async () => {
      const attached = buildAttached({ tempRelativePath: 'incoming/nao-existe.mp3' });
      await expectAsync(repository.saveAudio({ name: 'X', attached })).toBeRejected();
      try {
        await repository.saveAudio({ name: 'X', attached });
        fail('deveria rejeitar');
      } catch (error) {
        expect((error as AudioError).code).toBe('FILE_NOT_FOUND');
      }
    });

    it('rejeita quando não há espaço suficiente', async () => {
      fake.freeBytes = 10;
      try {
        await repository.saveAudio({ name: 'X', attached: buildAttached() });
        fail('deveria rejeitar');
      } catch (error) {
        expect((error as AudioError).code).toBe('NO_SPACE');
      }
    });

    it('faz rollback completo quando a escrita do índice falha', async () => {
      fake.failOn('writeTextFile', INDEX_TMP_PATH);

      try {
        await repository.saveAudio({ name: 'Falha', attached: buildAttached() });
        fail('deveria rejeitar');
      } catch (error) {
        expect((error as AudioError).code).toBe('SAVE_FAILED');
      }

      // Nenhum arquivo de áudio nem índice temporário sobrando.
      const arquivos = await fake.listFiles(FILES_DIR, 'data');
      expect(arquivos).toEqual([]);
      expect(fake.has('data', INDEX_TMP_PATH)).toBeFalse();
      expect(fake.has('data', INDEX_PATH)).toBeFalse();
      expect(repository.items()).toEqual([]);
    });

    it('faz rollback quando a substituição do índice falha', async () => {
      fake.failOn('rename', INDEX_PATH);

      await expectAsync(
        repository.saveAudio({ name: 'Falha', attached: buildAttached() }),
      ).toBeRejected();

      const arquivos = await fake.listFiles(FILES_DIR, 'data');
      expect(arquivos).toEqual([]);
      expect(repository.items()).toEqual([]);
    });
  });

  describe('renomeação', () => {
    const item = buildStoredItem();

    beforeEach(() => {
      fake.seed('data', INDEX_PATH, JSON.stringify({ schemaVersion: 1, items: [item] }));
      fake.seed('data', item.relativePath, 'x');
    });

    it('altera só o nome e persiste entre "reinicializações"', async () => {
      const renomeado = await repository.renameAudio(item.id, '  Novo nome ');
      expect(renomeado).toEqual({ ...item, name: 'Novo nome' });

      const reiniciado = novaInstancia();
      await reiniciado.init();
      expect(reiniciado.items()).toEqual([renomeado]);
      expect(fake.has('data', item.relativePath)).toBeTrue();
    });

    it('rejeita nome vazio, nome longo e ID inexistente', async () => {
      for (const [id, nome, mensagem] of [
        [item.id, '  ', MENSAGENS.nomeObrigatorio],
        [item.id, 'x'.repeat(101), MENSAGENS.nomeMuitoLongo],
        ['nao-existe', 'Novo', MENSAGENS.audioNaoEncontrado],
      ]) {
        await expectAsync(repository.renameAudio(id, nome)).toBeRejectedWithError(AudioError, mensagem);
      }
    });

    it('mantém o nome anterior quando a gravação do índice falha', async () => {
      fake.failOn('writeTextFile', INDEX_TMP_PATH);
      await expectAsync(repository.renameAudio(item.id, 'Novo')).toBeRejectedWithError(
        AudioError,
        MENSAGENS.renomearFalhou,
      );
      expect(repository.getById(item.id)?.name).toBe(item.name);
    });
  });

  describe('troca do arquivo (corte)', () => {
    const item = buildStoredItem({ transcription: 'Texto antigo' });
    const trecho = buildAttached({
      tempRelativePath: 'incoming/trecho.m4a',
      originalFileName: 'mensagem.m4a',
      mimeType: 'audio/mp4',
      extension: 'm4a',
      durationMs: 900,
    });

    beforeEach(() => {
      fake.seed('data', INDEX_PATH, JSON.stringify({ schemaVersion: 1, items: [item] }));
      fake.seed('data', item.relativePath, 'audio inteiro');
      fake.seed('cache', trecho.tempRelativePath, 'trecho');
    });

    it('mantém nome, data e origem, troca o arquivo e descarta a transcrição', async () => {
      const novo = await repository.replaceAudioFile(item.id, trecho);

      expect(novo).toEqual({
        id: item.id,
        name: item.name,
        addedAt: item.addedAt,
        source: item.source,
        originalFileName: 'mensagem.m4a',
        storedFileName: novo.storedFileName,
        relativePath: `${FILES_DIR}/${novo.storedFileName}`,
        mimeType: 'audio/mp4',
        extension: 'm4a',
        sizeBytes: 6,
        durationMs: 900,
      });
      expect(fake.read('data', novo.relativePath)).toBe('trecho');
      expect(await fake.listFiles(FILES_DIR, 'data')).toEqual([novo.storedFileName]);
      expect(fake.has('cache', trecho.tempRelativePath)).toBeFalse();
      expect(fake.read('data', BACKUP_PATH)).not.toContain(item.storedFileName);

      const reiniciado = novaInstancia();
      await reiniciado.init();
      expect(reiniciado.items()).toEqual([novo]);
    });

    for (const [metodo, caminho] of [
      ['copy', '.tmp-'],
      ['writeTextFile', INDEX_TMP_PATH],
      ['rename', INDEX_PATH],
    ]) {
      it(`preserva o áudio original quando falha em ${metodo} (${caminho})`, async () => {
        await repository.init();
        fake.failOn(metodo, caminho);
        await expectAsync(repository.replaceAudioFile(item.id, trecho)).toBeRejectedWithError(
          AudioError,
          MENSAGENS.salvarFalhou,
        );
        expect(repository.items()).toEqual([item]);
        expect(fake.read('data', item.relativePath)).toBe('audio inteiro');
        expect(await fake.listFiles(FILES_DIR, 'data')).toEqual([item.storedFileName]);
        // Ao reabrir, o áudio original continua na biblioteca.
        const reiniciado = novaInstancia();
        await reiniciado.init();
        expect(reiniciado.items()).toEqual([item]);
      });
    }
  });

  describe('transcrição', () => {
    const item = buildStoredItem();

    beforeEach(() => {
      fake.seed('data', INDEX_PATH, JSON.stringify({ schemaVersion: 1, items: [item] }));
      fake.seed('data', item.relativePath, 'x');
    });

    it('persiste o texto e o mantém ao renomear', async () => {
      await repository.saveTranscription(item.id, 'Oi, vó.');
      await repository.renameAudio(item.id, 'Novo nome');

      const reiniciado = novaInstancia();
      await reiniciado.init();
      expect(reiniciado.items()).toEqual([
        { ...item, name: 'Novo nome', transcription: 'Oi, vó.' },
      ]);
    });

    it('espera outra gravação do índice terminar, sem perder nenhuma das duas', async () => {
      await repository.init();
      await Promise.all([
        repository.renameAudio(item.id, 'Novo nome'),
        repository.saveTranscription(item.id, 'Oi, vó.'),
      ]);
      expect(repository.getById(item.id)).toEqual({
        ...item,
        name: 'Novo nome',
        transcription: 'Oi, vó.',
      });
    });

    it('avisa quando a gravação falha e mantém o item como estava', async () => {
      fake.failOn('writeTextFile', INDEX_TMP_PATH);
      await expectAsync(repository.saveTranscription(item.id, 'Oi')).toBeRejectedWithError(
        AudioError,
        MENSAGENS.transcreverFalhou,
      );
      expect(repository.getById(item.id)).toEqual(item);
    });
  });

  describe('exclusão', () => {
    const a = buildStoredItem({ id: '4bf3a1de-0000-4000-8000-00000000000a' });
    const b = buildStoredItem({ id: '4bf3a1de-0000-4000-8000-00000000000b' });

    beforeEach(() => {
      fake.seed('data', INDEX_PATH, JSON.stringify({ schemaVersion: 1, items: [a, b] }));
      fake.seed('data', a.relativePath, 'x');
      fake.seed('data', b.relativePath, 'x');
    });

    it('remove o registro, o arquivo e a citação no backup, preservando os demais', async () => {
      await repository.deleteAudio(a.id);

      expect(repository.items().map((i) => i.id)).toEqual([b.id]);
      expect(fake.has('data', a.relativePath)).toBeFalse();
      expect(fake.has('data', b.relativePath)).toBeTrue();
      expect(fake.read('data', BACKUP_PATH)).not.toContain(a.id);

      const reiniciado = novaInstancia();
      await reiniciado.init();
      expect(reiniciado.items().map((i) => i.id)).toEqual([b.id]);
    });

    it('exclui um registro cujo arquivo já não existe', async () => {
      fake.files.delete(`data:${a.relativePath}`);
      await repository.deleteAudio(a.id);
      expect(repository.getById(a.id)).toBeUndefined();
    });

    it('rejeita ID inexistente', async () => {
      await expectAsync(repository.deleteAudio('nao-existe')).toBeRejectedWithError(
        AudioError,
        MENSAGENS.audioNaoEncontrado,
      );
    });

    for (const [metodo, caminho] of [
      ['writeTextFile', INDEX_TMP_PATH],
      ['rename', INDEX_PATH],
    ]) {
      it(`preserva registro e arquivo quando ${metodo} do índice falha`, async () => {
        fake.failOn(metodo, caminho);
        await expectAsync(repository.deleteAudio(a.id)).toBeRejectedWithError(
          AudioError,
          MENSAGENS.excluirFalhou,
        );
        expect(repository.items().length).toBe(2);
        expect(fake.has('data', a.relativePath)).toBeTrue();

        const reiniciado = novaInstancia();
        await reiniciado.init();
        expect(reiniciado.items().length).toBe(2);
      });
    }
  });

  describe('recuperação do índice', () => {
    it('recupera pelo backup quando o index.json está corrompido', async () => {
      const item = buildStoredItem();
      fake.seed('data', INDEX_PATH, '{"schemaVersion":1,"items":[trunc');
      fake.seed('data', BACKUP_PATH, JSON.stringify({ schemaVersion: 1, items: [item] }));
      fake.seed('data', item.relativePath, 'dado');

      await repository.init();
      expect(repository.items().length).toBe(1);
      expect(repository.loadError()).toBeFalse();

      // index.json restaurado com o conteúdo do backup.
      expect(JSON.parse(fake.read('data', INDEX_PATH) ?? '').items.length).toBe(1);
    });

    it('restaura o backup quando o index.json desapareceu', async () => {
      const item = buildStoredItem();
      fake.seed('data', BACKUP_PATH, JSON.stringify({ schemaVersion: 1, items: [item] }));
      fake.seed('data', item.relativePath, 'dado');

      await repository.init();
      expect(repository.items().length).toBe(1);
    });

    it('não apaga os áudios quando índice e backup estão inválidos', async () => {
      fake.seed('data', INDEX_PATH, 'corrompido');
      fake.seed('data', BACKUP_PATH, 'também corrompido');
      fake.seed('data', `${FILES_DIR}/orfao.mp3`, 'dado');

      await repository.init();
      expect(repository.loadError()).toBeTrue();
      expect(repository.items()).toEqual([]);
      expect(fake.has('data', `${FILES_DIR}/orfao.mp3`)).toBeTrue();
    });
  });

  describe('reconciliação', () => {
    it('detecta registro sem arquivo correspondente', async () => {
      const item = buildStoredItem();
      fake.seed('data', INDEX_PATH, JSON.stringify({ schemaVersion: 1, items: [item] }));

      await repository.init();
      expect(repository.reconciliation().missingFiles).toContain(item.id);
      // O registro permanece; nada é apagado.
      expect(repository.getById(item.id)).toBeDefined();
    });

    it('detecta arquivo órfão sem registro', async () => {
      fake.seed('data', `${FILES_DIR}/sem-registro.mp3`, 'dado');
      await repository.init();
      expect(repository.reconciliation().orphanFiles).toContain('sem-registro.mp3');
      expect(fake.has('data', `${FILES_DIR}/sem-registro.mp3`)).toBeTrue();
    });
  });

  it('ordena por data de adição, do mais recente para o mais antigo', async () => {
    const antigo = buildStoredItem({ id: '4bf3a1de-0000-4000-8000-00000000000a', addedAt: '2026-01-01T00:00:00.000Z' });
    const recente = buildStoredItem({ id: '4bf3a1de-0000-4000-8000-00000000000b', addedAt: '2026-07-01T00:00:00.000Z' });
    fake.seed('data', INDEX_PATH, JSON.stringify({ schemaVersion: 1, items: [antigo, recente] }));
    fake.seed('data', antigo.relativePath, 'x');
    fake.seed('data', recente.relativePath, 'x');

    await repository.init();
    expect(repository.items().map((i) => i.id)).toEqual([recente.id, antigo.id]);
  });

  it('limpa temporários abandonados preservando exclusões', async () => {
    fake.seed('cache', 'incoming/abandonado.mp3', 'x');
    fake.seed('cache', 'incoming/pendente.mp3', 'x');
    fake.seed('cache', 'recordings/velho.m4a', 'x');

    await repository.cleanupTempFiles(['incoming/pendente.mp3']);

    expect(fake.has('cache', 'incoming/abandonado.mp3')).toBeFalse();
    expect(fake.has('cache', 'recordings/velho.m4a')).toBeFalse();
    expect(fake.has('cache', 'incoming/pendente.mp3')).toBeTrue();
  });
});
