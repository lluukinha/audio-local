import { Component, inject, input } from '@angular/core';
import { IonIcon, NavController } from '@ionic/angular/standalone';

import { MENSAGENS } from '../../core/i18n/mensagens';

/** Barra inferior das telas principais: lista, adicionar e configurações. */
@Component({
  selector: 'app-bottom-nav',
  imports: [IonIcon],
  template: `
    <nav [attr.aria-label]="msg.navegacao">
      <button
        type="button"
        class="aba"
        [attr.aria-label]="msg.meusAudios"
        [title]="msg.meusAudios"
        [attr.aria-current]="atual() === 'audios' ? 'page' : null"
        (click)="abrir('audios')"
        data-testid="aba-audios"
      >
        <ion-icon name="list-outline" aria-hidden="true"></ion-icon>
      </button>
      <button
        type="button"
        class="adicionar"
        [attr.aria-label]="msg.adicionarAudio"
        [title]="msg.adicionarAudio"
        (click)="adicionar()"
        data-testid="botao-adicionar"
      >
        <ion-icon name="add-outline" aria-hidden="true"></ion-icon>
      </button>
      <button
        type="button"
        class="aba"
        [attr.aria-label]="msg.configuracoes"
        [title]="msg.configuracoes"
        [attr.aria-current]="atual() === 'configuracoes' ? 'page' : null"
        (click)="abrir('configuracoes')"
        data-testid="aba-configuracoes"
      >
        <ion-icon name="cog-outline" aria-hidden="true"></ion-icon>
      </button>
    </nav>
  `,
  styles: `
    nav {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      padding: 8px 12px calc(8px + var(--ion-safe-area-bottom, 0px));
      border-top: 1px solid var(--linha);
      background: var(--fundo);
    }
    button {
      border: 0;
      font: inherit;
      cursor: pointer;
      touch-action: manipulation;
    }
    .aba {
      display: grid;
      place-items: center;
      min-height: 52px;
      padding: 4px;
      color: var(--tinta-suave);
      background: none;
    }
    .aba ion-icon {
      font-size: 28px;
    }
    .aba[aria-current] {
      color: var(--marca-texto);
    }
    .adicionar {
      display: grid;
      place-items: center;
      width: 64px;
      height: 52px;
      border-radius: 10px;
      font-size: 30px;
      color: var(--marca-tinta);
      background: var(--marca);
    }
    .adicionar:active {
      transform: scale(0.95);
    }
  `,
})
export class BottomNavComponent {
  private readonly nav = inject(NavController);

  readonly atual = input.required<'audios' | 'configuracoes'>();
  readonly msg = MENSAGENS;

  abrir(aba: 'audios' | 'configuracoes'): void {
    if (aba !== this.atual()) {
      // Troca de aba: sem animação e sem empilhar telas.
      void this.nav.navigateRoot(`/${aba}`, { animated: false });
    }
  }

  adicionar(): void {
    void this.nav.navigateForward('/audios/novo');
  }
}
