/** Mensagens trocadas entre o TranscriptionService e o Web Worker. */
export interface PedidoDeTranscricao {
  /** Áudio mono em 16 kHz. */
  amostras: Float32Array;
  /** URL absoluta de `assets/transcricao/`, com barra no final. */
  arquivos: string;
}

export type RespostaDaTranscricao =
  | { tipo: 'progresso'; fracao: number; texto: string }
  | { tipo: 'concluida'; texto: string }
  | { tipo: 'erro'; detalhe: string };
