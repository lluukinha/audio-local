import { Component, computed, inject, Input, OnInit, signal, WritableSignal } from '@angular/core';
import {
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ModalController,
  ViewWillLeave,
} from '@ionic/angular/standalone';

import { mensagemDeErro } from '../../core/errors/audio-error';
import { idioma, MENSAGENS } from '../../core/i18n/mensagens';
import { AudioDecoderService } from '../../core/services/audio-decoder.service';
import { AudioPlayerService } from '../../core/services/audio-player.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { calcularOnda } from '../utils/waveform';
import type { OpcoesDeCorte } from './audio-crop.service';

type Borda = 'inicio' | 'fim';

const CORTE_KEY = 'corte';
const BARRAS = 72;
/** Menor taxa aceita por todos os navegadores: basta para desenhar e poupa memória. */
const TAXA_DA_ONDA = 8000;
const TRECHO_MINIMO_MS = 500;
/** Acima disso a forma de onda ocuparia memória demais; o corte funciona sem ela. */
const DURACAO_MAXIMA_DA_ONDA_MS = 60 * 60 * 1000;

/** Painel para escolher o trecho do áudio que será mantido. */
@Component({
  selector: 'app-audio-crop',
  templateUrl: './audio-crop.component.html',
  styleUrls: ['./audio-crop.component.scss'],
  imports: [IonButtons, IonContent, IonHeader, IonIcon, IonSpinner, IonTitle, IonToolbar],
})
export class AudioCropComponent implements OnInit, ViewWillLeave {
  private readonly decoder = inject(AudioDecoderService);
  private readonly player = inject(AudioPlayerService);
  private readonly feedback = inject(FeedbackService);
  private readonly modalCtrl = inject(ModalController);

  @Input({ required: true }) opcoes!: OpcoesDeCorte;
  @Input() ocupado: WritableSignal<boolean> = signal(false);

  readonly msg = MENSAGENS;
  readonly bordas: readonly Borda[] = ['inicio', 'fim'];
  readonly passos: readonly { ms: number; rotulo: string }[] = [
    { ms: -1000, rotulo: '−1' },
    { ms: -100, rotulo: '−0.1' },
    { ms: 100, rotulo: '+0.1' },
    { ms: 1000, rotulo: '+1' },
  ];

  readonly carregando = signal(true);
  readonly total = signal(0);
  readonly inicio = signal(0);
  readonly fim = signal(0);
  readonly desenho = signal('');
  readonly larguraDoDesenho = BARRAS;

  readonly podeConfirmar = computed(() => {
    const anterior = this.opcoes.intervalo;
    return (
      !this.carregando() &&
      !this.ocupado() &&
      this.total() > 0 &&
      (this.inicio() !== (anterior?.startMs ?? 0) || this.fim() !== (anterior?.endMs ?? this.total()))
    );
  });
  readonly posicao = computed(() => {
    const estado = this.player.state();
    return estado.key === CORTE_KEY && estado.status !== 'idle' ? estado.positionMs : null;
  });

  private arrastando: Borda | null = null;

  ngOnInit(): void {
    void this.carregar();
  }

  ionViewWillLeave(): void {
    this.player.stop();
  }

  tocando(): boolean {
    return this.player.isPlaying(CORTE_KEY);
  }

  valor(borda: Borda): number {
    return borda === 'inicio' ? this.inicio() : this.fim();
  }

  porcento(ms: number): number {
    return this.total() > 0 ? (ms / this.total()) * 100 : 0;
  }

  /** Minutos, segundos e décimos: 1:05.3 (ou 1:05,3 em português). */
  instante(ms: number): string {
    const decimos = Math.round(ms / 100);
    const minutos = Math.floor(decimos / 600);
    const segundos = String(Math.floor(decimos / 10) % 60).padStart(2, '0');
    return `${minutos}:${segundos}${this.separador()}${decimos % 10}`;
  }

  rotuloDoPasso(rotulo: string): string {
    return rotulo.replace('.', this.separador());
  }

  async alternarPrevia(): Promise<void> {
    const { relativePath, directory, mimeType } = this.opcoes.arquivo;
    try {
      await this.player.toggle({
        key: CORTE_KEY,
        relativePath,
        directory,
        mimeType,
        trecho: { startMs: this.inicio(), endMs: this.fim() },
      });
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'PLAYBACK_FAILED'));
    }
  }

  ajustar(borda: Borda, deltaMs: number): void {
    this.mover(borda, this.valor(borda) + deltaMs);
  }

  aoPressionar(evento: PointerEvent): void {
    if (this.ocupado() || this.total() === 0) {
      return;
    }
    const ms = this.instanteDoPonteiro(evento);
    // Tocar em qualquer ponto pega a alça mais próxima.
    this.arrastando =
      Math.abs(ms - this.inicio()) < Math.abs(ms - this.fim()) || ms < this.inicio() ? 'inicio' : 'fim';
    (evento.currentTarget as HTMLElement).setPointerCapture(evento.pointerId);
    this.mover(this.arrastando, ms);
  }

  aoArrastar(evento: PointerEvent): void {
    if (this.arrastando) {
      this.mover(this.arrastando, this.instanteDoPonteiro(evento));
    }
  }

  aoSoltar(): void {
    this.arrastando = null;
  }

  aoTeclar(evento: KeyboardEvent, borda: Borda): void {
    const deltas: Record<string, number> = {
      ArrowLeft: -100,
      ArrowDown: -100,
      ArrowRight: 100,
      ArrowUp: 100,
      PageDown: -1000,
      PageUp: 1000,
      Home: -this.total(),
      End: this.total(),
    };
    const delta = deltas[evento.key];
    if (delta !== undefined) {
      evento.preventDefault();
      this.ajustar(borda, delta);
    }
  }

  async confirmar(): Promise<void> {
    if (!this.podeConfirmar()) {
      return;
    }
    this.player.stop();
    this.ocupado.set(true);
    let concluido = false;
    try {
      const inteiro = this.inicio() === 0 && this.fim() === this.total();
      concluido = await this.opcoes.confirmar(
        inteiro ? null : { startMs: this.inicio(), endMs: this.fim() },
      );
    } catch (error) {
      await this.feedback.error(mensagemDeErro(error, 'CROP_FAILED'));
    } finally {
      this.ocupado.set(false);
    }
    if (concluido) {
      await this.modalCtrl.dismiss();
    }
  }

  async fechar(): Promise<void> {
    await this.modalCtrl.dismiss();
  }

  private async carregar(): Promise<void> {
    const { arquivo, durationMs, intervalo } = this.opcoes;
    let total = durationMs ?? 0;
    if (total <= DURACAO_MAXIMA_DA_ONDA_MS) {
      try {
        const amostras = await this.decoder.decodificarMono(arquivo, TAXA_DA_ONDA);
        total = Math.round((amostras.length / TAXA_DA_ONDA) * 1000);
        this.desenho.set(this.desenhar(calcularOnda(amostras, BARRAS)));
      } catch {
        // Sem forma de onda, ainda dá para cortar pela duração conhecida.
      }
    }
    this.total.set(total);
    this.inicio.set(intervalo?.startMs ?? 0);
    this.fim.set(intervalo?.endMs ?? total);
    this.carregando.set(false);
    if (total === 0) {
      await this.feedback.error(MENSAGENS.leituraFalhou);
      await this.fechar();
    }
  }

  private mover(borda: Borda, ms: number): void {
    const minimo = Math.min(TRECHO_MINIMO_MS, this.total());
    this.player.stop();
    if (borda === 'inicio') {
      this.inicio.set(Math.round(Math.max(0, Math.min(ms, this.fim() - minimo))));
    } else {
      this.fim.set(Math.round(Math.min(this.total(), Math.max(ms, this.inicio() + minimo))));
    }
  }

  private instanteDoPonteiro(evento: PointerEvent): number {
    const { left, width } = (evento.currentTarget as HTMLElement).getBoundingClientRect();
    return Math.max(0, Math.min(1, (evento.clientX - left) / width)) * this.total();
  }

  private desenhar(alturas: number[]): string {
    return alturas
      .map((altura, i) => {
        const metade = Math.max(1.5, altura * 48);
        return `M${i + 0.2} ${(50 - metade).toFixed(1)}h.6v${(metade * 2).toFixed(1)}h-.6z`;
      })
      .join('');
  }

  private separador(): string {
    return idioma() === 'pt' ? ',' : '.';
  }
}
