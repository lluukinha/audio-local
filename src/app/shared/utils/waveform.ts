/** Resume as amostras em `barras` alturas de 0 a 1, em relação ao ponto mais alto do áudio. */
export function calcularOnda(amostras: Float32Array, barras: number): number[] {
  const alturas = Array.from({ length: barras }, (_, i) => {
    const fim = Math.floor(((i + 1) * amostras.length) / barras);
    let pico = 0;
    for (let j = Math.floor((i * amostras.length) / barras); j < fim; j++) {
      pico = Math.max(pico, Math.abs(amostras[j]));
    }
    return pico;
  });
  const maior = Math.max(...alturas);
  return maior > 0 ? alturas.map((altura) => altura / maior) : alturas;
}
