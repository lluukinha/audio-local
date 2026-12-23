import { calcularOnda } from './waveform';
import { encodeWav } from './wav.util';

describe('calcularOnda', () => {
  it('resume o áudio em alturas relativas ao ponto mais alto', () => {
    const amostras = new Float32Array(100);
    amostras[10] = 0.25;
    amostras[60] = -0.5;
    expect(calcularOnda(amostras, 4)).toEqual([0.5, 0, 1, 0]);
  });

  it('aceita silêncio e áudio com menos amostras do que barras', () => {
    expect(calcularOnda(new Float32Array(8), 2)).toEqual([0, 0]);
    expect(calcularOnda(Float32Array.of(1), 3)).toEqual([0, 0, 1]);
  });
});

describe('encodeWav', () => {
  it('gera um arquivo que o navegador decodifica com a mesma duração e canais', async () => {
    const wav = encodeWav([new Float32Array(8000).fill(0.5), new Float32Array(8000)], 8000);
    const audio = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await wav.arrayBuffer());
    expect(audio.numberOfChannels).toBe(2);
    expect(audio.duration).toBeCloseTo(1, 2);
    expect(audio.getChannelData(0)[4000]).toBeCloseTo(0.5, 2);
  });
});
