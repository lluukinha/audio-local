import { dividirEmTrechos, TAXA_AMOSTRAGEM } from './audio-segments';

function som(segundos: number): Float32Array {
  return Float32Array.from({ length: segundos * TAXA_AMOSTRAGEM }, (_, i) => Math.sin(i / 10) / 4);
}

describe('dividirEmTrechos', () => {
  it('mantém um áudio curto inteiro', () => {
    const amostras = som(12);
    expect(dividirEmTrechos(amostras)).toEqual([
      { inicio: 0, fim: amostras.length, silencioso: false },
    ]);
  });

  it('corta áudios longos na pausa, sem perder nem repetir amostras', () => {
    const amostras = som(70);
    amostras.fill(0, 24 * TAXA_AMOSTRAGEM, 25 * TAXA_AMOSTRAGEM);

    const trechos = dividirEmTrechos(amostras);

    expect(trechos[0].fim / TAXA_AMOSTRAGEM).toBeGreaterThan(24);
    expect(trechos[0].fim / TAXA_AMOSTRAGEM).toBeLessThan(25);
    trechos.forEach((trecho, i) => {
      expect(trecho.inicio).toBe(i === 0 ? 0 : trechos[i - 1].fim);
      expect(trecho.fim - trecho.inicio).toBeLessThanOrEqual(30 * TAXA_AMOSTRAGEM);
    });
    expect(trechos[trechos.length - 1].fim).toBe(amostras.length);
  });

  it('marca silêncio, mas não um trecho com som em só uma parte', () => {
    const amostras = new Float32Array(20 * TAXA_AMOSTRAGEM);
    expect(dividirEmTrechos(amostras)[0].silencioso).toBeTrue();
    amostras.set(som(1), 10 * TAXA_AMOSTRAGEM);
    expect(dividirEmTrechos(amostras)[0].silencioso).toBeFalse();
  });

  it('aceita áudio vazio', () => {
    expect(dividirEmTrechos(new Float32Array(0))).toEqual([]);
  });
});
