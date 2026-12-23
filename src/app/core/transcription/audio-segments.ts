export const TAXA_AMOSTRAGEM = 16000;

const MAXIMO_S = 30;
const MINIMO_S = 20;
const JANELA_S = 0.2;
/** Abaixo deste volume (RMS) uma janela é tratada como silêncio. */
const VOLUME_DE_SILENCIO = 0.0015;

export interface Trecho {
  inicio: number;
  fim: number;
  silencioso: boolean;
}

/**
 * Divide o áudio em trechos de até 30 s, o limite do Whisper. Cada corte cai no
 * ponto mais quieto entre 20 s e 30 s, para não partir uma palavra ao meio.
 */
export function dividirEmTrechos(amostras: Float32Array): Trecho[] {
  const janela = Math.round(JANELA_S * TAXA_AMOSTRAGEM);
  const trechos: Trecho[] = [];
  let inicio = 0;
  while (inicio < amostras.length) {
    const fim =
      amostras.length - inicio <= MAXIMO_S * TAXA_AMOSTRAGEM
        ? amostras.length
        : pontoMaisQuieto(
            amostras,
            inicio + MINIMO_S * TAXA_AMOSTRAGEM,
            inicio + MAXIMO_S * TAXA_AMOSTRAGEM,
            janela,
          );
    trechos.push({ inicio, fim, silencioso: ehSilencio(amostras, inicio, fim, janela) });
    inicio = fim;
  }
  return trechos;
}

function pontoMaisQuieto(amostras: Float32Array, de: number, ate: number, janela: number): number {
  let melhor = ate;
  let menorVolume = Infinity;
  for (let i = de; i + janela <= ate; i += janela / 2) {
    const atual = volume(amostras, i, i + janela);
    if (atual < menorVolume) {
      menorVolume = atual;
      melhor = i + janela / 2;
    }
  }
  return melhor;
}

function ehSilencio(amostras: Float32Array, inicio: number, fim: number, janela: number): boolean {
  for (let i = inicio; i < fim; i += janela) {
    if (volume(amostras, i, Math.min(i + janela, fim)) > VOLUME_DE_SILENCIO) {
      return false;
    }
  }
  return true;
}

function volume(amostras: Float32Array, de: number, ate: number): number {
  let soma = 0;
  for (let i = de; i < ate; i++) {
    soma += amostras[i] * amostras[i];
  }
  return Math.sqrt(soma / (ate - de));
}
