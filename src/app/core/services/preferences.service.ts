import { Injectable, signal } from '@angular/core';

export type Lado = 'esquerda' | 'direita';

export const REPRODUZIR_AO_TOCAR_KEY = 'reproduzirAoTocar';
export const LADO_DA_LISTA_KEY = 'ladoDaLista';

/** Preferências de uso da lista de áudios, guardadas no aparelho. */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private readonly reproduzirAoTocarSignal = signal(ler(REPRODUZIR_AO_TOCAR_KEY) !== 'nao');
  private readonly ladoDaListaSignal = signal<Lado>(
    ler(LADO_DA_LISTA_KEY) === 'direita' ? 'direita' : 'esquerda',
  );

  /** Tocar em uma linha reproduz o áudio; se não, abre os detalhes. */
  readonly reproduzirAoTocar = this.reproduzirAoTocarSignal.asReadonly();
  /** Lado da lista quando ela divide a tela com os detalhes. */
  readonly ladoDaLista = this.ladoDaListaSignal.asReadonly();

  definirReproduzirAoTocar(ativo: boolean): void {
    gravar(REPRODUZIR_AO_TOCAR_KEY, ativo ? 'sim' : 'nao');
    this.reproduzirAoTocarSignal.set(ativo);
  }

  definirLadoDaLista(lado: Lado): void {
    gravar(LADO_DA_LISTA_KEY, lado);
    this.ladoDaListaSignal.set(lado);
  }
}

function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function gravar(chave: string, valor: string): void {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    // Sem armazenamento, a escolha vale só até fechar o app.
  }
}
