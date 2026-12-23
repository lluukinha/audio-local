import { AudioItem } from '../../core/models/audio-item.model';
import { buscarAudios } from './audio-search';

function audio(name: string, transcription?: string): AudioItem {
  return { id: name, name, transcription } as AudioItem;
}

describe('buscarAudios', () => {
  const vovo = audio('Recado da Vovó');
  const reuniao = audio(
    'Reunião',
    'Bom dia a todos, vamos começar falando do orçamento. A decisão ficou para quinta-feira, depois do almoço, com a equipe inteira presente.',
  );
  const itens = [vovo, reuniao];
  const nomes = (busca: string) => buscarAudios(itens, busca).map(({ item }) => item.name);

  it('devolve tudo, na mesma ordem, com a busca vazia', () => {
    expect(nomes('   ')).toEqual(['Recado da Vovó', 'Reunião']);
  });

  it('ignora acentos, maiúsculas e a ordem das palavras', () => {
    expect(nomes('vovo')).toEqual(['Recado da Vovó']);
    expect(nomes('REUNIÃO')).toEqual(['Reunião']);
    expect(nomes('reunia\u0303o')).toEqual(['Reunião']);
    expect(nomes('vovó recado')).toEqual(['Recado da Vovó']);
  });

  it('exige todas as palavras, somando nome e transcrição', () => {
    expect(nomes('reuniao orcamento')).toEqual(['Reunião']);
    expect(nomes('vovo orcamento')).toEqual([]);
  });

  it('mostra o trecho da transcrição só quando o nome não basta', () => {
    expect(buscarAudios(itens, 'reuniao')[0].trecho).toBeNull();
    const trecho = buscarAudios(itens, 'decisao')[0].trecho;
    expect(trecho).toMatch(/^….*decisão ficou para quinta-feira.*…$/);
    expect(buscarAudios(itens, 'bom dia')[0].trecho).toMatch(/^Bom dia/);
  });

  it('trata símbolos de expressão regular como texto comum', () => {
    expect(nomes('.*')).toEqual([]);
  });
});
