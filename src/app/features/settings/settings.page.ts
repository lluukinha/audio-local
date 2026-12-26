import { Component, inject } from '@angular/core';
import {
  IonContent,
  IonFooter,
  IonHeader,
  IonToggle,
  IonToolbar,
  ToggleCustomEvent,
} from '@ionic/angular/standalone';

import { Idioma, MENSAGENS } from '../../core/i18n/mensagens';
import { LanguageService } from '../../core/services/language.service';
import { LayoutService } from '../../core/services/layout.service';
import { Lado, PreferencesService } from '../../core/services/preferences.service';
import { ThemeService } from '../../core/services/theme.service';
import { BottomNavComponent } from '../../shared/components/bottom-nav.component';

@Component({
  selector: 'app-settings',
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss'],
  imports: [BottomNavComponent, IonContent, IonFooter, IonHeader, IonToggle, IonToolbar],
})
export class SettingsPage {
  readonly theme = inject(ThemeService);
  readonly language = inject(LanguageService);
  readonly layout = inject(LayoutService);
  readonly preferencias = inject(PreferencesService);
  readonly msg = MENSAGENS;

  /** Cada idioma aparece no próprio idioma, para ser reconhecido por quem o fala. */
  readonly idiomas: readonly { valor: Idioma; nome: string }[] = [
    { valor: 'pt', nome: 'Português' },
    { valor: 'en', nome: 'English' },
  ];

  readonly lados: readonly Lado[] = ['esquerda', 'direita'];

  mudarTema(event: ToggleCustomEvent): void {
    this.theme.escolher(event.detail.checked ? 'escuro' : 'claro');
  }
}
