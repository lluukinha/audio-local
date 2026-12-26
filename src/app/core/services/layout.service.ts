import { Injectable, signal } from '@angular/core';

/**
 * Ao abrir um dobrável, a janela pode crescer sem que o WebView atualize as dimensões
 * do aparelho. Em telas grandes, mantenha a divisão quando o teclado reduzir a altura.
 * A largura disponível deve sempre comportar os dois painéis.
 */
export const TELA_DIVIDIDA =
  '(min-width: 600px) and (min-height: 600px), ' +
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
