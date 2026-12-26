import { Injectable } from '@angular/core';

import { Capacitor } from '@capacitor/core';

import { AudioLocalNative } from '../native/audio-local-native';
import { definirIdioma, Idioma, idioma } from '../i18n/mensagens';

export const IDIOMA_STORAGE_KEY = 'idioma';

/**
 * Idioma do aplicativo. Até o usuário escolher um, segue o aparelho: português
 * (de qualquer país) mostra o app em português; os demais, em inglês.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  readonly idioma = idioma;

  /** Chamado uma vez na inicialização do aplicativo. */
  init(): void {
    this.aplicar(this.escolhido());
    window.addEventListener('languagechange', () => {
      if (this.escolhido() === null) {
        this.aplicar(null);
      }
    });
  }

  escolher(novo: Idioma): void {
    try {
      localStorage.setItem(IDIOMA_STORAGE_KEY, novo);
    } catch {
      // Sem armazenamento, a escolha vale só até fechar o app.
    }
    this.aplicar(novo);
  }

  private aplicar(preferencia: Idioma | null): void {
    const novo = preferencia ?? idiomaDoAparelho(navigator.language);
    if (Capacitor.getPlatform() === 'ios') {
      void AudioLocalNative.setShareLanguage?.({ language: preferencia }).catch((erro) =>
        console.warn('Não foi possível atualizar o idioma da extensão.', erro),
      );
    }
    definirIdioma(novo);
    document.documentElement.lang = novo === 'pt' ? 'pt-BR' : 'en';
  }

  private escolhido(): Idioma | null {
    try {
      const valor = localStorage.getItem(IDIOMA_STORAGE_KEY);
      return valor === 'pt' || valor === 'en' ? valor : null;
    } catch {
      return null;
    }
  }
}

/** Converte o idioma do aparelho (ex.: "pt-PT", "de-DE") em um idioma do app. */
export function idiomaDoAparelho(locale: string): Idioma {
  return /^pt\b/i.test(locale) ? 'pt' : 'en';
}
