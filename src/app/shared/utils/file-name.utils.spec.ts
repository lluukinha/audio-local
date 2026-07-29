import {
  getExtension,
  isSafeRelativePath,
  resolveAudioExtension,
  sanitizeExportFileName,
  stripExtension,
} from './file-name.utils';

describe('sanitizeExportFileName', () => {
  it('mantém nomes comuns', () => {
    expect(sanitizeExportFileName('Recado da vovó')).toBe('Recado da vovó');
  });

  it('remove separadores de caminho e path traversal', () => {
    expect(sanitizeExportFileName('../../etc/passwd')).toBe('etc passwd');
    expect(sanitizeExportFileName('a/b\\c')).toBe('a b c');
  });

  it('remove caracteres reservados do sistema de arquivos', () => {
    expect(sanitizeExportFileName('a<b>c:d"e|f?g*h')).toBe('abcdefgh');
  });

  it('remove pontos iniciais', () => {
    expect(sanitizeExportFileName('...oculto')).toBe('oculto');
  });

  it('colapsa espaços repetidos', () => {
    expect(sanitizeExportFileName('a    b')).toBe('a b');
  });

  it('usa "audio" como reserva quando nada sobra', () => {
    expect(sanitizeExportFileName('///***')).toBe('audio');
    expect(sanitizeExportFileName('')).toBe('audio');
  });

  it('limita a 100 caracteres', () => {
    expect(sanitizeExportFileName('x'.repeat(300)).length).toBeLessThanOrEqual(100);
  });
});

describe('resolveAudioExtension', () => {
  it('preserva a extensão original quando é áudio conhecido', () => {
    expect(resolveAudioExtension('voz.MP3', 'application/octet-stream')).toBe('mp3');
  });

  it('deriva a extensão do MIME type quando o nome não ajuda', () => {
    expect(resolveAudioExtension('audio_sem_extensao', 'audio/mpeg')).toBe('mp3');
    expect(resolveAudioExtension('gravacao', 'audio/mp4')).toBe('m4a');
  });

  it('normaliza mp4 de áudio para m4a', () => {
    expect(resolveAudioExtension('som.mp4', 'audio/mp4')).toBe('m4a');
  });

  it('retorna null quando não é possível confirmar que é áudio', () => {
    expect(resolveAudioExtension('doc.pdf', 'application/pdf')).toBeNull();
  });
});

describe('isSafeRelativePath', () => {
  it('aceita caminhos relativos simples', () => {
    expect(isSafeRelativePath('incoming/abc.mp3')).toBeTrue();
  });

  it('rejeita path traversal', () => {
    expect(isSafeRelativePath('../segredo.mp3')).toBeFalse();
    expect(isSafeRelativePath('incoming/../../x')).toBeFalse();
  });

  it('rejeita caminho absoluto, contra-barra e dois-pontos', () => {
    expect(isSafeRelativePath('/etc/passwd')).toBeFalse();
    expect(isSafeRelativePath('a\\b')).toBeFalse();
    expect(isSafeRelativePath('C:/x')).toBeFalse();
  });

  it('rejeita vazio e segmentos vazios', () => {
    expect(isSafeRelativePath('')).toBeFalse();
    expect(isSafeRelativePath('a//b')).toBeFalse();
  });
});

describe('getExtension / stripExtension', () => {
  it('extrai a extensão em minúsculas', () => {
    expect(getExtension('Voz.M4A')).toBe('m4a');
  });

  it('retorna vazio sem extensão', () => {
    expect(getExtension('semextensao')).toBe('');
    expect(getExtension('.oculto')).toBe('');
  });

  it('remove a extensão preservando o restante', () => {
    expect(stripExtension('mensagem.da.vovo.mp3')).toBe('mensagem.da.vovo');
    expect(stripExtension('semextensao')).toBe('semextensao');
  });
});
