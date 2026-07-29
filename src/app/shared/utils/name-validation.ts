export const NOME_MAXIMO = 100;

export interface NameValidationResult {
  valid: boolean;
  /** Nome normalizado (sem espaços nas pontas). */
  value: string;
  error: 'obrigatorio' | 'muito-longo' | null;
}

/**
 * Regras do campo "Nome do áudio": obrigatório, sem espaços nas pontas,
 * mínimo de 1 caractere útil e máximo de 100 caracteres.
 */
export function validateAudioName(raw: string): NameValidationResult {
  const value = raw.trim();
  if (value.length === 0) {
    return { valid: false, value, error: 'obrigatorio' };
  }
  if (value.length > NOME_MAXIMO) {
    return { valid: false, value, error: 'muito-longo' };
  }
  return { valid: true, value, error: null };
}
