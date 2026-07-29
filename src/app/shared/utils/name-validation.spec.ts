import { validateAudioName } from './name-validation';

describe('validateAudioName', () => {
  it('aceita um nome comum e remove espaços das pontas', () => {
    const result = validateAudioName('  Recado da vovó  ');
    expect(result.valid).toBeTrue();
    expect(result.value).toBe('Recado da vovó');
    expect(result.error).toBeNull();
  });

  it('rejeita nome vazio', () => {
    const result = validateAudioName('');
    expect(result.valid).toBeFalse();
    expect(result.error).toBe('obrigatorio');
  });

  it('rejeita nome composto apenas por espaços', () => {
    const result = validateAudioName('     ');
    expect(result.valid).toBeFalse();
    expect(result.error).toBe('obrigatorio');
  });

  it('aceita nome com exatamente 1 caractere útil', () => {
    expect(validateAudioName(' a ').valid).toBeTrue();
  });

  it('aceita nome com exatamente 100 caracteres', () => {
    expect(validateAudioName('a'.repeat(100)).valid).toBeTrue();
  });

  it('rejeita nome com mais de 100 caracteres', () => {
    const result = validateAudioName('a'.repeat(101));
    expect(result.valid).toBeFalse();
    expect(result.error).toBe('muito-longo');
  });

  it('mede o limite após remover espaços das pontas', () => {
    expect(validateAudioName(`  ${'a'.repeat(100)}  `).valid).toBeTrue();
  });
});
