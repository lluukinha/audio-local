import { AudioDatePipe } from '../../shared/pipes/audio-date.pipe';
import { TamanhoArquivoPipe } from '../../shared/pipes/file-size.pipe';
import { AudioError, mensagemDeErro } from '../errors/audio-error';
import { definirIdioma, MENSAGENS } from '../i18n/mensagens';
import { TEXTOS_EN } from '../i18n/mensagens.en';
import { IDIOMA_STORAGE_KEY, idiomaDoAparelho, LanguageService } from './language.service';

describe('LanguageService', () => {
  let idiomaAparelho: jasmine.Spy;

  const abrirApp = (): LanguageService => {
    const service = new LanguageService();
    service.init();
    return service;
  };

  beforeEach(() => {
    localStorage.removeItem(IDIOMA_STORAGE_KEY);
    idiomaAparelho = spyOnProperty(navigator, 'language').and.returnValue('pt-BR');
  });

  afterEach(() => {
    localStorage.removeItem(IDIOMA_STORAGE_KEY);
    definirIdioma('pt');
    document.documentElement.lang = 'pt-BR';
  });

  it('usa português só em aparelhos em português', () => {
    for (const locale of ['pt', 'pt-BR', 'pt-PT', 'PT-br']) {
      expect(idiomaDoAparelho(locale)).withContext(locale).toBe('pt');
    }
    for (const locale of ['en-US', 'es-ES', 'de', 'ptx', '']) {
      expect(idiomaDoAparelho(locale)).withContext(locale).toBe('en');
    }
  });

  it('segue o aparelho até o usuário escolher, inclusive quando o idioma dele muda', () => {
    abrirApp();
    expect(MENSAGENS.meusAudios).toBe('Meus áudios');

    idiomaAparelho.and.returnValue('de-DE');
    window.dispatchEvent(new Event('languagechange'));
    expect(MENSAGENS.meusAudios).toBe('My audios');
    expect(document.documentElement.lang).toBe('en');
  });

  it('a escolha persiste e prevalece sobre o aparelho', () => {
    abrirApp().escolher('en');
    const reaberto = abrirApp();
    expect(reaberto.idioma()).toBe('en');
    expect(MENSAGENS.excluir).toBe('Delete');

    window.dispatchEvent(new Event('languagechange'));
    expect(reaberto.idioma()).toBe('en');
  });

  it('traduz erros, datas e tamanhos', () => {
    idiomaAparelho.and.returnValue('en-GB');
    abrirApp();
    expect(new AudioError('NO_SPACE').userMessage).toBe(TEXTOS_EN.semEspaco);
    expect(mensagemDeErro(new Error('x'), 'DELETE_FAILED')).toBe(TEXTOS_EN.excluirFalhou);
    expect(new TamanhoArquivoPipe().transform(1536)).toBe('1.5 KB');
    expect(new AudioDatePipe().transform('2026-07-18T12:00:00.000Z')).toContain('18 Jul 2026');
  });

  it('não deixa texto em português na versão em inglês', () => {
    for (const [chave, texto] of Object.entries(TEXTOS_EN)) {
      expect(texto).withContext(chave).toMatch(/\S/);
      expect(texto).withContext(chave).not.toMatch(/[áàâãéêíóôõúç]/i);
    }
  });
});
