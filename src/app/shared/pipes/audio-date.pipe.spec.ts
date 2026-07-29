import { AudioDatePipe } from './audio-date.pipe';

describe('AudioDatePipe', () => {
  const pipe = new AudioDatePipe();

  it('converte ISO UTC para o fuso local no formato dd/MM/yyyy, HH:mm', () => {
    const iso = '2026-07-18T15:30:00.000Z';
    const local = new Date(Date.parse(iso));
    const dd = String(local.getDate()).padStart(2, '0');
    const mm = String(local.getMonth() + 1).padStart(2, '0');
    const hh = String(local.getHours()).padStart(2, '0');
    const min = String(local.getMinutes()).padStart(2, '0');
    expect(pipe.transform(iso)).toBe(`${dd}/${mm}/${local.getFullYear()}, ${hh}:${min}`);
  });

  it('retorna vazio para entradas inválidas', () => {
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
    expect(pipe.transform('não é data')).toBe('');
  });
});
