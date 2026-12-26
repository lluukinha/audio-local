import { AudioItem } from '../../core/models/audio-item.model';

/**
 * Procura no nome, sem diferenciar acentos nem maiúsculas. Todas as palavras
 * precisam aparecer, em qualquer ordem. Mantém a ordem da lista.
 */
export function buscarAudios(itens: readonly AudioItem[], busca: string): AudioItem[] {
  const palavras = simplificar(busca).split(/\s+/).filter(Boolean);
  return itens.filter((item) => {
    const nome = simplificar(item.name);
    return palavras.every((palavra) => nome.includes(palavra));
  });
}

function simplificar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}
