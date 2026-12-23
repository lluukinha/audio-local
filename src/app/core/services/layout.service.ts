import { Injectable, signal } from '@angular/core';

/**
 * Dobrável aberto (ou tablet): os dois lados da tela têm pelo menos 600 px, o que exclui a
 * tela externa e celulares comuns deitados. Usa o tamanho do aparelho, e não o da janela,
 * para o teclado não desfazer a divisão; `min-width` cobre a janela em multitarefa.
 */
export const TELA_DIVIDIDA =
  '(min-width: 600px) and (min-device-width: 600px) and (min-device-height: 600px)';

/** Diz se a lista e os detalhes cabem lado a lado e qual áudio aparece nos detalhes. */
@Injectable({ providedIn: 'root' })
export class LayoutService {
  private readonly consulta = window.matchMedia(TELA_DIVIDIDA);
  private readonly divididoSignal = signal(this.consulta.matches);
  private readonly selecionadoSignal = signal<string | null>(null);

  readonly dividido = this.divididoSignal.asReadonly();
  readonly selecionadoId = this.selecionadoSignal.asReadonly();

  constructor() {
    // Muda ao abrir ou fechar o aparelho, sem reiniciar o app.
    this.consulta.addEventListener('change', ({ matches }) => this.divididoSignal.set(matches));
  }

  selecionar(id: string): void {
    this.selecionadoSignal.set(id);
  }
}
