import { AudioItem } from '../../core/models/audio-item.model';

const CONTEXTO_ANTES = 24;
const TAMANHO_DO_TRECHO = 90;

export interface ResultadoDaBusca {
  item: AudioItem;
  /** Parte da transcrição que explica o resultado; `null` se o nome já basta. */
  trecho: string | null;
}

/**
 * Procura no nome e na transcrição, sem diferenciar acentos nem maiúsculas.
 * Todas as palavras precisam aparecer, em qualquer ordem. Mantém a ordem da lista.
 */
export function buscarAudios(itens: readonly AudioItem[], busca: string): ResultadoDaBusca[] {
  const palavras = simplificar(busca).split(/\s+/).filter(Boolean);
  const resultados: ResultadoDaBusca[] = [];
  for (const item of itens) {
    const nome = simplificar(item.name);
    const foraDoNome = palavras.filter((palavra) => !nome.includes(palavra));
    if (foraDoNome.length === 0) {
      resultados.push({ item, trecho: null });
      continue;
    }
    const transcricao = simplificar(item.transcription ?? '');
    if (foraDoNome.every((palavra) => transcricao.includes(palavra))) {
      const posicao = transcricao.indexOf(foraDoNome[0]);
      resultados.push({ item, trecho: recortar(item.transcription ?? '', posicao) });
    }
  }
  return resultados;
}

/** Troca caractere por caractere, para as posições valerem também no texto original. */
function simplificar(texto: string): string {
  return texto
    .normalize('NFC')
    .replace(/[^\x20-\x7e]/g, (c) => c.normalize('NFD')[0])
    .toLowerCase();
}

function recortar(original: string, posicao: number): string {
  const texto = original.normalize('NFC');
  let inicio = Math.max(0, posicao - CONTEXTO_ANTES);
  if (inicio > 0) {
    // Começa em uma palavra inteira.
    const espaco = texto.indexOf(' ', inicio);
    inicio = espaco >= 0 && espaco < posicao ? espaco + 1 : posicao;
  }
  const fim = inicio + TAMANHO_DO_TRECHO;
  return `${inicio > 0 ? '…' : ''}${texto.slice(inicio, fim).trim()}${fim < texto.length ? '…' : ''}`;
}
