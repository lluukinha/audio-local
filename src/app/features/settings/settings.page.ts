import { Component, inject } from '@angular/core';
import {
  IonContent,
  IonFooter,
  IonHeader,
  IonToggle,
  IonToolbar,
  ToggleCustomEvent,
} from '@ionic/angular/standalone';

import { MENSAGENS } from '../../core/i18n/mensagens';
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
  readonly msg = MENSAGENS;

  mudarTema(event: ToggleCustomEvent): void {
    this.theme.escolher(event.detail.checked ? 'escuro' : 'claro');
  }
}
