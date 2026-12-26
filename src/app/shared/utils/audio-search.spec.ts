import { AudioItem } from '../../core/models/audio-item.model';
import { buscarAudios } from './audio-search';

describe('buscarAudios', () => {
  const itens = ['Recado da Vovó', 'Reunião'].map((name) => ({ id: name, name }) as AudioItem);
  const nomes = (busca: string) => buscarAudios(itens, busca).map(({ name }) => name);

  it('devolve tudo, na mesma ordem, com a busca vazia', () => {
    expect(nomes('   ')).toEqual(['Recado da Vovó', 'Reunião']);
  });

  it('ignora acentos, maiúsculas e a ordem das palavras', () => {
    expect(nomes('vovo')).toEqual(['Recado da Vovó']);
    expect(nomes('REUNIÃO')).toEqual(['Reunião']);
    expect(nomes('reunia\u0303o')).toEqual(['Reunião']);
    expect(nomes('vovó recado')).toEqual(['Recado da Vovó']);
  });

  it('exige todas as palavras', () => {
    expect(nomes('recado reuniao')).toEqual([]);
  });

  it('trata símbolos de expressão regular como texto comum', () => {
    expect(nomes('.*')).toEqual([]);
  });
});
