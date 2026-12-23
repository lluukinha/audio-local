import { MENSAGENS } from '../i18n/mensagens';

export type AudioErrorCode =
  | 'NAME_REQUIRED'
  | 'NAME_TOO_LONG'
  | 'FILE_REQUIRED'
  | 'READ_FAILED'
  | 'INVALID_AUDIO'
  | 'UNSUPPORTED_FORMAT'
  | 'PLAYBACK_UNSUPPORTED'
  | 'MIC_PERMISSION_DENIED'
  | 'ALREADY_RECORDING'
  | 'RECORDING_FAILED'
  | 'NO_SPACE'
  | 'SAVE_FAILED'
  | 'DELETE_FAILED'
  | 'RENAME_FAILED'
  | 'PLAYBACK_FAILED'
  | 'SHARE_FAILED'
  | 'EXPORT_FAILED'
  | 'FILE_NOT_FOUND'
  | 'MULTIPLE_FILES'
  | 'AUDIO_NOT_FOUND'
  | 'INDEX_LOAD_FAILED';

const USER_MESSAGES: Record<AudioErrorCode, string> = {
  NAME_REQUIRED: MENSAGENS.nomeObrigatorio,
  NAME_TOO_LONG: MENSAGENS.nomeMuitoLongo,
  FILE_REQUIRED: MENSAGENS.arquivoObrigatorio,
  READ_FAILED: MENSAGENS.leituraFalhou,
  INVALID_AUDIO: MENSAGENS.arquivoInvalido,
  UNSUPPORTED_FORMAT: MENSAGENS.formatoNaoSuportado,
  PLAYBACK_UNSUPPORTED: MENSAGENS.formatoNaoReproduzivel,
  MIC_PERMISSION_DENIED: MENSAGENS.permissaoMicrofoneNegada,
  ALREADY_RECORDING: MENSAGENS.gravacaoEmAndamento,
  RECORDING_FAILED: MENSAGENS.gravacaoFalhou,
  NO_SPACE: MENSAGENS.semEspaco,
  SAVE_FAILED: MENSAGENS.salvarFalhou,
  RENAME_FAILED: MENSAGENS.renomearFalhou,
  DELETE_FAILED: MENSAGENS.excluirFalhou,
  PLAYBACK_FAILED: MENSAGENS.reproduzirFalhou,
  SHARE_FAILED: MENSAGENS.compartilharFalhou,
  EXPORT_FAILED: MENSAGENS.salvarCopiaFalhou,
  FILE_NOT_FOUND: MENSAGENS.arquivoOriginalNaoEncontrado,
  MULTIPLE_FILES: MENSAGENS.apenasUmAudio,
  AUDIO_NOT_FOUND: MENSAGENS.audioNaoEncontrado,
  INDEX_LOAD_FAILED: MENSAGENS.dadosLocaisFalharam,
};

/**
 * Erro de domínio do aplicativo. `userMessage` é sempre uma mensagem segura
 * em pt-BR; detalhes técnicos ficam apenas em `cause`, para logs de desenvolvimento.
 */
export class AudioError extends Error {
  readonly code: AudioErrorCode;
  readonly userMessage: string;

  constructor(code: AudioErrorCode, cause?: unknown) {
    super(USER_MESSAGES[code]);
    this.name = 'AudioError';
    this.code = code;
    this.userMessage = USER_MESSAGES[code];
    if (cause !== undefined) {
      (this as { cause?: unknown }).cause = cause;
    }
  }
}

/** Converte qualquer erro em uma mensagem segura para o usuário final. */
export function mensagemDeErro(error: unknown, fallback: AudioErrorCode): string {
  if (error instanceof AudioError) {
    return error.userMessage;
  }
  return USER_MESSAGES[fallback];
}
