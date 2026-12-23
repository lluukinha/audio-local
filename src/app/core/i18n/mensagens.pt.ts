/**
 * Textos em português do Brasil. É o idioma de referência: as chaves daqui
 * definem o que os outros idiomas precisam traduzir.
 */
export const TEXTOS_PT = {
  // Erros exigidos pela especificação
  nomeObrigatorio: 'Informe um nome para o áudio.',
  arquivoObrigatorio: 'Selecione ou grave um áudio.',
  leituraFalhou: 'Não foi possível ler este arquivo.',
  arquivoInvalido: 'O arquivo selecionado não é um áudio válido.',
  formatoNaoSuportado: 'Este formato de áudio não é suportado.',
  permissaoMicrofoneNegada: 'A permissão do microfone foi negada.',
  semEspaco: 'Não há espaço suficiente para salvar o áudio.',
  salvarFalhou: 'Não foi possível salvar o áudio.',
  reproduzirFalhou: 'Não foi possível reproduzir o áudio.',
  compartilharFalhou: 'Não foi possível compartilhar o áudio.',
  renomearFalhou: 'Não foi possível renomear o áudio.',
  excluirFalhou: 'Não foi possível excluir o áudio.',
  salvarCopiaFalhou: 'Não foi possível salvar a cópia.',
  arquivoOriginalNaoEncontrado: 'O arquivo original não foi encontrado.',
  apenasUmAudio: 'Esta versão permite importar apenas um áudio por vez.',
  audioNaoEncontrado: 'Áudio não encontrado.',
  dadosLocaisFalharam: 'Os dados locais não puderam ser carregados.',
  transcreverFalhou: 'Não foi possível transcrever o áudio.',
  transcricaoVazia: 'Nenhuma fala foi encontrada neste áudio.',
  transcricaoOcupada: 'Outro áudio está sendo transcrito. Aguarde terminar.',
  transcricaoLonga: 'Só é possível transcrever áudios de até 1 hora.',

  // Erros complementares
  formatoNaoReproduzivel: 'Este formato de áudio não pode ser reproduzido neste dispositivo.',
  nomeMuitoLongo: 'O nome pode ter no máximo 100 caracteres.',
  gravacaoEmAndamento: 'Já existe uma gravação em andamento.',
  gravacaoFalhou: 'Não foi possível concluir a gravação.',
  gravacaoInterrompida: 'A gravação foi interrompida pelo sistema. Você pode usar o trecho gravado ou descartá-lo.',

  // Sucesso e informações
  audioSalvo: 'Áudio salvo com sucesso.',
  audioRenomeado: 'Áudio renomeado com sucesso.',
  audioExcluido: 'Áudio excluído com sucesso.',
  copiaSalva: 'Cópia salva com sucesso.',
  audioRecebido: 'Áudio recebido. Revise o nome e salve.',

  // Confirmações
  descartarTitulo: 'Descartar alterações?',
  descartarTexto: 'O áudio anexado e o nome informado serão perdidos.',
  descartarConfirmar: 'Descartar',
  continuarEditando: 'Continuar editando',
  substituirTitulo: 'Substituir arquivo?',
  substituirTexto: 'Já existe um áudio anexado. Deseja substituí-lo pelo novo arquivo?',
  substituirConfirmar: 'Substituir',
  renomearTitulo: 'Renomear áudio',
  excluirTitulo: 'Excluir áudio?',
  excluirTexto: 'será excluído definitivamente deste aplicativo. Esta ação não pode ser desfeita.',
  cancelar: 'Cancelar',

  // Permissão do microfone
  microfonePermissaoTitulo: 'Permissão do microfone',
  microfonePermissaoTexto:
    'Para gravar, permita o acesso ao microfone nas configurações do sistema.',
  abrirConfiguracoes: 'Abrir configurações',

  // Rótulos gerais
  meusAudios: 'Meus áudios',
  adicionarAudio: 'Adicionar áudio',
  adicionarPrimeiroAudio: 'Adicionar primeiro áudio',
  nenhumAudioSalvo: 'Nenhum áudio salvo',
  nenhumAudioSalvoDetalhe: 'Grave, selecione ou compartilhe um áudio com este aplicativo.',
  reproduzir: 'Reproduzir',
  pausar: 'Pausar',
  compartilhar: 'Compartilhar',
  salvarCopia: 'Salvar cópia',
  excluir: 'Excluir',
  renomear: 'Renomear',
  salvar: 'Salvar',
  verDetalhes: 'Ver detalhes',
  transcricao: 'Transcrição',
  transcrever: 'Transcrever',
  transcreverDeNovo: 'Transcrever de novo',
  transcrevendo: 'Transcrevendo…',
  transcricaoAviso: 'O texto é gerado no aparelho, sem internet, e pode conter erros.',
  copiarTexto: 'Copiar texto',
  textoCopiado: 'Texto copiado.',
  copiarFalhou: 'Não foi possível copiar o texto.',
  de: 'de',
  navegacao: 'Navegação principal',
  configuracoes: 'Configurações',
  aparencia: 'Aparência',
  modoEscuro: 'Modo escuro',
  idioma: 'Idioma',
  maisOpcoes: 'Mais opções',
  salvarAudio: 'Salvar áudio',
  gravarAudio: 'Gravar áudio',
  selecionarArquivo: 'Selecionar arquivo',
  removerArquivo: 'Remover arquivo',
  nomeDoAudio: 'Nome do áudio',
  voltar: 'Voltar',
  voltarParaLista: 'Voltar para a lista',

  reproduzindo: 'Reproduzindo',
  pausado: 'Pausado',
  carregando: 'Carregando…',
  salvando: 'Salvando…',
  contagemUm: 'áudio',
  contagemVarios: 'áudios',
  listaDeAudios: 'Lista de áudios',
  detalhesDoAudio: 'Detalhes do áudio',
  dataDeAdicao: 'Data de adição',
  nomeOriginal: 'Nome original do arquivo',
  duracao: 'Duração',
  tamanho: 'Tamanho',
  origem: 'Origem',
  exemploDeNome: 'Ex.: Recado da vovó',
  arquivoAnexado: 'Arquivo anexado',
  semAnexo: 'Nenhum arquivo anexado. Grave um áudio ou selecione um arquivo do dispositivo.',

  // Anúncios para leitores de tela
  reproducaoIniciada: 'Reprodução iniciada',
  reproducaoPausada: 'Reprodução pausada',
  reproducaoRetomada: 'Reprodução retomada',
  reproducaoConcluida: 'Reprodução concluída',

  // Gravação
  gravando: 'Gravando…',
  aguardandoPermissao: 'Aguardando permissão…',
  finalizando: 'Finalizando…',
  gravacaoPronta: 'Gravação pronta.',
  toqueParaGravar: 'Toque em “Iniciar” para gravar.',
  gravacaoTitulo: 'Gravar áudio',
  gravacaoNomeArquivo: 'Gravação',
  iniciar: 'Iniciar',
  parar: 'Parar',
  usarGravacao: 'Usar gravação',
  descartarGravacao: 'Descartar',

  // Origem do áudio
  origemGravacao: 'Gravação feita no aplicativo',
  origemArquivo: 'Arquivo selecionado no dispositivo',
  origemCompartilhamento: 'Recebido por compartilhamento',
} as const;

export type MensagemChave = keyof typeof TEXTOS_PT;
export type Textos = Record<MensagemChave, string>;
