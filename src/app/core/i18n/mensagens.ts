import { signal } from '@angular/core';

import { TEXTOS_EN } from './mensagens.en';
import { MensagemChave, Textos, TEXTOS_PT } from './mensagens.pt';

export type { MensagemChave } from './mensagens.pt';
export type Idioma = 'pt' | 'en';

const TEXTOS: Record<Idioma, Textos> = { pt: TEXTOS_PT, en: TEXTOS_EN };

const idiomaSignal = signal<Idioma>('pt');

/** Idioma em uso. Quem decide o valor é o LanguageService. */
export const idioma = idiomaSignal.asReadonly();

export function definirIdioma(novo: Idioma): void {
  idiomaSignal.set(novo);
}

/**
 * Textos exibidos ao usuário, sempre no idioma atual. Cada leitura consulta o
 * signal, então as telas se atualizam sozinhas ao trocar de idioma. Por isso,
 * não guarde um texto em constante: guarde a chave e leia na hora de exibir.
 */
export const MENSAGENS: Readonly<Textos> = new Proxy<Textos>(TEXTOS_PT, {
  get: (_alvo, chave) => TEXTOS[idiomaSignal()][chave as MensagemChave],
});
