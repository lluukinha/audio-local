import { inject, Injectable } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular/standalone';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

import { AudioPlayerService } from './audio-player.service';

export interface ConfirmOptions {
  header: string;
  message: string;
  confirmText: string;
  cancelText: string;
  destructive?: boolean;
}

export interface ChooseOptions<T extends string> {
  header: string;
  message: string;
  options: readonly { id: T; text: string; destructive?: boolean }[];
  cancelText: string;
}

export interface PromptOptions {
  header: string;
  label: string;
  value: string;
  maxLength: number;
  confirmText: string;
  cancelText: string;
  /** Mensagem de erro para o texto digitado, ou `null` se for válido. */
  validate: (value: string) => string | null;
}

/**
 * Centraliza toasts, alertas de confirmação, feedback tátil e sonoro.
 * O tom sonoro só é emitido quando nenhum áudio está em reprodução e o
 * volume é discreto; o modo silencioso do sistema é respeitado.
 */
@Injectable({ providedIn: 'root' })
export class FeedbackService {
  private readonly toastCtrl = inject(ToastController);
  private readonly alertCtrl = inject(AlertController);
  private readonly player = inject(AudioPlayerService);

  private audioContext: AudioContext | null = null;

  async success(message: string): Promise<void> {
    await this.hapticImpact();
    this.playDiscreetTone();
    await this.presentToast(message, 'success', 2000);
  }

  async error(message: string): Promise<void> {
    await this.hapticError();
    await this.presentToast(message, 'danger', 4000);
  }

  async info(message: string): Promise<void> {
    await this.presentToast(message, 'medium', 2500);
  }

  async confirm(options: ConfirmOptions): Promise<boolean> {
    const alert = await this.alertCtrl.create({
      header: options.header,
      message: options.message,
      buttons: [
        { text: options.cancelText, role: 'cancel' },
        { text: options.confirmText, role: options.destructive ? 'destructive' : 'confirm' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    return role !== 'cancel' && role !== 'backdrop';
  }

  /** Oferece mais de uma ação. Retorna `null` se o usuário cancelar. */
  async choose<T extends string>(options: ChooseOptions<T>): Promise<T | null> {
    const alert = await this.alertCtrl.create({
      header: options.header,
      message: options.message,
      buttons: [
        ...options.options.map(({ id, text, destructive }) => ({
          text,
          role: id,
          cssClass: destructive ? 'alert-button-role-destructive' : '',
          htmlAttributes: { 'data-testid': `escolha-${id}` },
        })),
        { text: options.cancelText, role: 'cancel' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    return options.options.find(({ id }) => id === role)?.id ?? null;
  }

  /** Pede um texto ao usuário. Retorna `null` se ele cancelar. */
  async prompt(options: PromptOptions): Promise<string | null> {
    const alert = await this.alertCtrl.create({
      header: options.header,
      inputs: [
        {
          name: 'valor',
          type: 'text',
          value: options.value,
          attributes: { maxlength: options.maxLength, 'aria-label': options.label },
        },
      ],
      buttons: [
        { text: options.cancelText, role: 'cancel' },
        {
          text: options.confirmText,
          role: 'confirm',
          handler: (dados: { valor: string }) => {
            const erro = options.validate(dados.valor);
            if (erro !== null) {
              // Mantém o diálogo aberto e explica o problema.
              alert.message = erro;
              return false;
            }
            return true;
          },
        },
      ],
    });
    alert.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
        event.preventDefault();
        alert.querySelector<HTMLButtonElement>('.alert-button-role-confirm')?.click();
      }
    });
    await alert.present();
    alert.querySelector('input')?.focus();
    const { data, role } = await alert.onDidDismiss<{ values: { valor: string } }>();
    return role === 'confirm' && data ? data.values.valor : null;
  }

  private async presentToast(
    message: string,
    color: 'success' | 'danger' | 'medium',
    durationMs: number,
  ): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: durationMs,
      position: 'top',
      icon: color === 'success' ? 'checkmark-outline' : 'alert-circle-outline',
      cssClass: ['aviso', `aviso-${color}`],
      htmlAttributes: { 'aria-live': 'polite' },
    });
    await toast.present();
  }

  private async hapticImpact(): Promise<void> {
    try {
      await Haptics.impact({ style: ImpactStyle.Light });
    } catch {
      // Háptico indisponível (web ou dispositivo sem vibração).
    }
  }

  private async hapticError(): Promise<void> {
    try {
      await Haptics.notification({ type: NotificationType.Error });
    } catch {
      // Háptico indisponível.
    }
  }

  /** Tom curto e discreto de confirmação; nunca sobrepõe um áudio em reprodução. */
  private playDiscreetTone(): void {
    if (this.player.state().status === 'playing') {
      return;
    }
    try {
      this.audioContext = this.audioContext ?? new AudioContext();
      const ctx = this.audioContext;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = 880;
      gain.gain.setValueAtTime(0.03, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.12);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start();
      oscillator.stop(ctx.currentTime + 0.12);
    } catch {
      // Sem áudio de interface quando o contexto não puder ser criado.
    }
  }
}
