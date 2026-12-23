import { MensagemChave, MENSAGENS } from '../i18n/mensagens';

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
  | 'INDEX_LOAD_FAILED'
  | 'CROP_FAILED'
  | 'TRANSCRIPTION_FAILED'
  | 'TRANSCRIPTION_EMPTY'
  | 'TRANSCRIPTION_BUSY'
  | 'TRANSCRIPTION_TOO_LONG';

const USER_MESSAGES: Record<AudioErrorCode, MensagemChave> = {
  NAME_REQUIRED: 'nomeObrigatorio',
  NAME_TOO_LONG: 'nomeMuitoLongo',
  FILE_REQUIRED: 'arquivoObrigatorio',
  READ_FAILED: 'leituraFalhou',
  INVALID_AUDIO: 'arquivoInvalido',
  UNSUPPORTED_FORMAT: 'formatoNaoSuportado',
  PLAYBACK_UNSUPPORTED: 'formatoNaoReproduzivel',
  MIC_PERMISSION_DENIED: 'permissaoMicrofoneNegada',
  ALREADY_RECORDING: 'gravacaoEmAndamento',
  RECORDING_FAILED: 'gravacaoFalhou',
  NO_SPACE: 'semEspaco',
  SAVE_FAILED: 'salvarFalhou',
  RENAME_FAILED: 'renomearFalhou',
  DELETE_FAILED: 'excluirFalhou',
  PLAYBACK_FAILED: 'reproduzirFalhou',
  SHARE_FAILED: 'compartilharFalhou',
  EXPORT_FAILED: 'salvarCopiaFalhou',
  FILE_NOT_FOUND: 'arquivoOriginalNaoEncontrado',
  MULTIPLE_FILES: 'apenasUmAudio',
  AUDIO_NOT_FOUND: 'audioNaoEncontrado',
  INDEX_LOAD_FAILED: 'dadosLocaisFalharam',
  CROP_FAILED: 'cortarFalhou',
  TRANSCRIPTION_FAILED: 'transcreverFalhou',
  TRANSCRIPTION_EMPTY: 'transcricaoVazia',
  TRANSCRIPTION_BUSY: 'transcricaoOcupada',
  TRANSCRIPTION_TOO_LONG: 'transcricaoLonga',
};

/**
 * Erro de domínio do aplicativo. `userMessage` é sempre uma mensagem segura
 * no idioma do aplicativo; detalhes técnicos ficam apenas em `cause`, para logs de desenvolvimento.
 */
export class AudioError extends Error {
  readonly code: AudioErrorCode;
  readonly userMessage: string;

  constructor(code: AudioErrorCode, cause?: unknown) {
    super(MENSAGENS[USER_MESSAGES[code]]);
    this.name = 'AudioError';
    this.code = code;
    this.userMessage = MENSAGENS[USER_MESSAGES[code]];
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
  return MENSAGENS[USER_MESSAGES[fallback]];
}
