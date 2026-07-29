import { TestBed } from '@angular/core/testing';

import { AudioError } from '../errors/audio-error';
import { AUDIO_LOCAL_NATIVE } from '../native/audio-local-native';
import type { TempAudioFile } from '../native/audio-local-native.definitions';
import { createFakeNativePlugin } from '../../testing/fake-native-plugin';
import { AudioFilePickerService, normalizeTempAudioFile } from './audio-file-picker.service';

function buildTempFile(overrides: Partial<TempAudioFile> = {}): TempAudioFile {
  return {
    relativePath: 'incoming/escolhido.m4a',
    originalFileName: 'voz.m4a',
    mimeType: 'audio/mp4',
    extension: 'm4a',
    sizeBytes: 512,
    durationMs: null,
    ...overrides,
  };
}

describe('normalizeTempAudioFile (normalização de importações externas)', () => {
  it('normaliza um arquivo de áudio válido', () => {
    const attached = normalizeTempAudioFile(buildTempFile(), 'external-share');
    expect(attached.source).toBe('external-share');
    expect(attached.mimeType).toBe('audio/mp4');
    expect(attached.extension).toBe('m4a');
    expect(attached.tempRelativePath).toBe('incoming/escolhido.m4a');
  });

  it('deriva a extensão do MIME quando o nome original não tem extensão', () => {
    const attached = normalizeTempAudioFile(
      buildTempFile({ originalFileName: 'sem-extensao', mimeType: 'audio/ogg', extension: '' }),
      'external-share',
    );
    expect(attached.extension).toBe('ogg');
  });

  it('corrige MIME genérico usando a extensão de áudio conhecida', () => {
    const attached = normalizeTempAudioFile(
      buildTempFile({ mimeType: 'application/octet-stream', originalFileName: 'voz.mp3', extension: 'mp3' }),
      'file-picker',
    );
    expect(attached.mimeType).toBe('audio/mpeg');
  });

  it('rejeita conteúdo que não pode ser confirmado como áudio', () => {
    expect(() =>
      normalizeTempAudioFile(
        buildTempFile({ originalFileName: 'doc.pdf', mimeType: 'application/pdf', extension: 'pdf' }),
        'file-picker',
      ),
    ).toThrowMatching((e) => e instanceof AudioError && e.code === 'INVALID_AUDIO');
  });

  it('rejeita caminho temporário inseguro', () => {
    expect(() =>
      normalizeTempAudioFile(buildTempFile({ relativePath: '../../x.mp3' }), 'file-picker'),
    ).toThrowMatching((e) => e instanceof AudioError && e.code === 'INVALID_AUDIO');
  });

  it('rejeita arquivo vazio', () => {
    expect(() =>
      normalizeTempAudioFile(buildTempFile({ sizeBytes: 0 }), 'file-picker'),
    ).toThrowMatching((e) => e instanceof AudioError && e.code === 'READ_FAILED');
  });
});

describe('AudioFilePickerService', () => {
  function setup(pluginOverrides: Parameters<typeof createFakeNativePlugin>[0]): AudioFilePickerService {
    TestBed.configureTestingModule({
      providers: [{ provide: AUDIO_LOCAL_NATIVE, useValue: createFakeNativePlugin(pluginOverrides) }],
    });
    return TestBed.inject(AudioFilePickerService);
  }

  it('retorna null quando o usuário cancela', async () => {
    const service = setup({ pickAudioFile: () => Promise.resolve({ status: 'canceled' }) });
    expect(await service.pick()).toBeNull();
  });

  it('retorna o anexo com origem file-picker', async () => {
    const service = setup({
      pickAudioFile: () => Promise.resolve({ status: 'picked', file: buildTempFile() }),
    });
    const attached = await service.pick();
    expect(attached?.source).toBe('file-picker');
    expect(attached?.sizeBytes).toBe(512);
  });

  it('converte falhas nativas em AudioError de leitura', async () => {
    const service = setup({ pickAudioFile: () => Promise.reject(new Error('io error')) });
    try {
      await service.pick();
      fail('deveria rejeitar');
    } catch (error) {
      expect((error as AudioError).code).toBe('READ_FAILED');
    }
  });
});
