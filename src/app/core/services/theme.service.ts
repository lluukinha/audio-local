import { Injectable, signal } from '@angular/core';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';

export type Tema = 'claro' | 'escuro';

/** Mesma chave lida pelo script de index.html, que evita o clarão ao abrir. */
export const TEMA_STORAGE_KEY = 'tema';

/** Tema claro/escuro: segue o sistema até o usuário escolher um deles. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly sistemaEscuro = window.matchMedia('(prefers-color-scheme: dark)');
  private readonly temaSignal = signal<Tema>('claro');
  readonly tema = this.temaSignal.asReadonly();

  /** Chamado uma vez na inicialização do aplicativo. */
  init(): void {
    this.aplicar(this.escolhido() ?? this.temaDoSistema());
    this.sistemaEscuro.addEventListener('change', () => {
      if (this.escolhido() === null) {
        this.aplicar(this.temaDoSistema());
      }
    });
  }

  escolher(novo: Tema): void {
    try {
      localStorage.setItem(TEMA_STORAGE_KEY, novo);
    } catch {
      // Sem armazenamento, a escolha vale só até fechar o app.
    }
    this.aplicar(novo);
  }

  private temaDoSistema(): Tema {
    return this.sistemaEscuro.matches ? 'escuro' : 'claro';
  }

  private escolhido(): Tema | null {
    try {
      const salvo = localStorage.getItem(TEMA_STORAGE_KEY);
      return salvo === 'claro' || salvo === 'escuro' ? salvo : null;
    } catch {
      return null;
    }
  }

  private aplicar(tema: Tema): void {
    this.temaSignal.set(tema);
    document.documentElement.classList.toggle('escuro', tema === 'escuro');
    if (Capacitor.isNativePlatform()) {
      // Ícones das barras do sistema: claros no tema escuro e vice-versa.
      const style = tema === 'escuro' ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
      SystemBars.setStyle({ style }).catch(() => undefined);
    }
  }
}
