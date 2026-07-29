Atue como um engenheiro mobile sênior especializado em Ionic, Angular, Capacitor, TypeScript, Kotlin e Swift.

Crie um aplicativo mobile completo, funcional e pronto para compilação chamado provisoriamente “AudioLocal”, com o identificador “com.example.audiolocal”. O aplicativo deve funcionar em Android e iOS.

Não entregue apenas uma explicação conceitual ou pseudocódigo. Gere uma implementação real, incluindo o projeto Ionic/Angular, serviços, páginas, componentes, configurações do Capacitor, código nativo Android, Share Extension do iOS, testes e documentação de execução.

======================================================================
1. OBJETIVO DO APLICATIVO
======================================================================

O aplicativo será uma biblioteca pessoal de arquivos de áudio.

Ele deve permitir:

1. Gravar um novo áudio usando o microfone do dispositivo.
2. Selecionar um arquivo de áudio existente no dispositivo.
3. Receber um arquivo de áudio compartilhado por outro aplicativo, como WhatsApp, Telegram, gerenciador de arquivos ou gravador de voz.
4. Salvar o áudio localmente com um nome definido pelo usuário.
5. Listar todos os áudios armazenados.
6. Reproduzir um áudio.
7. Compartilhar um áudio usando a folha nativa de compartilhamento.
8. Salvar ou exportar uma cópia do áudio para outro local escolhido pelo usuário.
9. Consultar os detalhes de um áudio.

O aplicativo deve funcionar totalmente offline e não pode depender de backend, API, autenticação, conta, banco de dados remoto ou conexão com a internet.

Todo o conteúdo, incluindo fontes, ícones e demais recursos utilizados pela interface, deve estar empacotado localmente. Não carregar recursos de CDN em tempo de execução.

O aplicativo não deve incluir:

- Login ou criação de conta.
- Sincronização em nuvem.
- Analytics ou telemetria.
- Publicidade.
- Transcrição de áudio.
- Conversão de formatos.
- Edição ou corte de áudio.
- Reprodução em segundo plano.
- Importação de vários áudios simultaneamente.
- Exclusão de áudio nesta primeira versão.
- Alteração do nome depois que o áudio já tiver sido salvo.

A interface e todas as mensagens devem estar em português do Brasil.

======================================================================
2. TECNOLOGIAS E PADRÕES
======================================================================

Utilize:

- Ionic Framework.
- Angular com componentes standalone.
- TypeScript com strict mode habilitado.
- Capacitor em uma versão estável e compatível com Ionic e Angular.
- Plugins oficiais do Capacitor sempre que atenderem corretamente ao requisito.
- Kotlin para integrações nativas do Android.
- Swift para integrações nativas do iOS e para a Share Extension.
- Angular Signals ou uma solução simples baseada em RxJS para o estado local.
- HTMLAudioElement ou mecanismo nativo equivalente para reprodução.
- Capacitor Filesystem para gerenciamento dos arquivos internos e do JSON de metadados, complementado por código nativo quando necessário.

Não utilizar Cordova, salvo se existir uma limitação técnica comprovada e não houver alternativa compatível com Capacitor.

Quando um plugin de terceiros for necessário:

- Escolher um plugin mantido e compatível com a versão utilizada do Capacitor.
- Encapsular o plugin em um serviço próprio da aplicação.
- Documentar o nome e a versão da dependência.
- Não espalhar chamadas diretas ao plugin pelas páginas.
- Caso nenhum plugin confiável atenda ao requisito, criar um plugin Capacitor local em Kotlin e Swift.

Não utilizar “any” sem justificativa técnica.

Não deixar TODOs, mocks permanentes, métodos vazios ou trechos de pseudocódigo.

======================================================================
3. TELAS E ROTAS
======================================================================

O aplicativo terá exatamente três telas principais:

1. Lista de áudios.
2. Cadastro de áudio.
3. Detalhes do áudio.

Utilize as seguintes rotas:

- /audios
- /audios/novo
- /audios/:id

A rota inicial deve ser /audios.

Quando o aplicativo receber um áudio compartilhado externamente, deverá preparar o arquivo e direcionar o usuário para /audios/novo, com o arquivo já anexado.

Isso precisa funcionar quando:

- O aplicativo estiver fechado.
- O aplicativo estiver aberto.
- O aplicativo estiver em segundo plano.
- O processo do aplicativo tiver sido recriado pelo sistema.

======================================================================
4. TELA DE CADASTRO DE ÁUDIO
======================================================================

A tela de cadastro deve permitir criar um registro a partir de três origens:

- Gravação feita dentro do aplicativo.
- Seleção de arquivo no dispositivo.
- Arquivo recebido por compartilhamento externo.

Elementos da tela:

- Título “Adicionar áudio”.
- Botão de voltar claramente visível.
- Campo “Nome do áudio”.
- Botão “Gravar áudio”.
- Botão “Selecionar arquivo”.
- Área mostrando o arquivo atualmente anexado.
- Controle para reproduzir uma prévia do arquivo anexado.
- Botão “Remover arquivo”, antes de salvar.
- Botão principal “Salvar áudio”.

Regras do campo de nome:

- Campo obrigatório.
- Remover espaços no início e no final.
- Não aceitar um valor composto apenas por espaços.
- Mínimo de 1 caractere útil.
- Máximo de 100 caracteres.
- Permitir nomes duplicados, pois cada registro será identificado por UUID.
- Não utilizar o nome digitado como nome físico principal do arquivo interno.
- Se um arquivo for selecionado ou compartilhado e o campo estiver vazio, preencher inicialmente com o nome original do arquivo, sem a extensão.
- O usuário poderá alterar esse nome antes de salvar.

Regras do arquivo:

- Apenas um áudio pode estar anexado por vez.
- Caso o usuário escolha outro arquivo, pedir confirmação antes de substituir o arquivo atual.
- Aceitar arquivos identificados como áudio pelo sistema.
- Validar MIME type, extensão, legibilidade e disponibilidade do arquivo.
- Não confiar somente na extensão.
- Não realizar transcodificação.
- Caso o formato não possa ser reproduzido pela plataforma, informar claramente que o formato não é suportado.
- Preservar a extensão original quando ela for válida.
- Mostrar, quando disponíveis:
  - Nome original do arquivo.
  - Duração.
  - Tamanho.
  - Origem: gravação, arquivo selecionado ou compartilhamento externo.

Gravação:

- A gravação deve acontecer dentro da própria tela, usando modal, painel ou componente interno, sem criar uma quarta página.
- Solicitar permissão de microfone apenas quando o usuário iniciar a gravação.
- Mostrar um contador de duração.
- Disponibilizar ações “Iniciar”, “Parar”, “Usar gravação” e “Descartar”.
- Impedir que duas gravações aconteçam ao mesmo tempo.
- Interromper e tratar corretamente chamadas, perda de foco ou interrupções do sistema.
- Usar um formato de áudio amplamente suportado pelo dispositivo, preferencialmente M4A/AAC quando disponível.
- Não impor limite artificial de duração; tratar falta de espaço de armazenamento.
- Exibir mensagem clara quando a permissão for negada.
- Oferecer orientação para abrir as configurações do sistema quando a permissão tiver sido negada permanentemente.

Botão de salvar:

- Permanecer desabilitado enquanto o nome ou o arquivo forem inválidos.
- Mostrar estado de carregamento durante o salvamento.
- Impedir duplo clique e salvamento duplicado.
- Definir a data de adição somente no momento em que o salvamento for concluído.
- Após o salvamento, navegar para /audios/:id do áudio recém-criado.
- Mostrar uma confirmação visual de sucesso.

Caso o usuário tente sair da tela com alterações não salvas:

- Exibir uma confirmação.
- Permitir continuar editando.
- Permitir descartar.
- Ao descartar, apagar arquivos temporários criados pelo aplicativo.

======================================================================
5. TELA DE LISTAGEM
======================================================================

A tela deve ter:

- Título “Meus áudios”.
- Botão principal “Adicionar áudio”.
- Lista de todos os áudios armazenados.
- Ordenação por data de adição, do mais recente para o mais antigo.
- Estado vazio quando não houver registros.

Estado vazio:

- Texto: “Nenhum áudio salvo”.
- Texto complementar: “Grave, selecione ou compartilhe um áudio com este aplicativo.”
- Botão “Adicionar primeiro áudio”.

Cada item da lista deve mostrar:

- Nome do áudio em destaque.
- Data de adição.
- Duração, quando disponível.
- Botão “Reproduzir” ou “Pausar”.
- Botão “Compartilhar”.
- Botão “Salvar cópia”.

Ao tocar fora dos botões de ação, o item deve abrir a rota /audios/:id.

Os botões internos não devem acionar acidentalmente a navegação para a tela de detalhes.

Data:

- Armazenar internamente em UTC no formato ISO 8601.
- Exibir no fuso horário local do dispositivo.
- Formato visual em português do Brasil: dd/MM/yyyy, HH:mm.

Reprodução na lista:

- Apenas um áudio pode ser reproduzido por vez.
- Iniciar outro áudio deve pausar o áudio anterior.
- O botão deve mudar entre “Reproduzir” e “Pausar”.
- Destacar visualmente o item que está sendo reproduzido.
- Liberar recursos corretamente ao trocar de página ou encerrar a reprodução.
- Caso o arquivo esteja ausente ou corrompido, mostrar uma mensagem sem quebrar a lista.

Não carregar todos os arquivos de áudio em memória ao abrir a lista. Carregar apenas os metadados e abrir o arquivo sob demanda.

======================================================================
6. TELA DE DETALHES
======================================================================

A tela deve apresentar:

- Botão de voltar bem visível.
- Nome do áudio em destaque.
- Data de adição.
- Nome original do arquivo, quando disponível.
- Duração, quando disponível.
- Tamanho, quando disponível.
- Origem do áudio, quando disponível.
- Botão grande “Reproduzir” ou “Pausar”.
- Botão grande “Compartilhar”.
- Botão grande “Salvar cópia”.

Se o ID da rota não existir:

- Mostrar uma mensagem “Áudio não encontrado”.
- Disponibilizar botão para voltar à lista.
- Não deixar a aplicação em estado de erro.

======================================================================
7. MODELO DE DADOS
======================================================================

Utilize uma estrutura equivalente a:

AudioLibraryIndex = {
  schemaVersion: 1,
  items: AudioItem[]
}

AudioItem = {
  id: string;
  name: string;
  originalFileName: string;
  storedFileName: string;
  relativePath: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  durationMs?: number;
  addedAt: string;
  source: 'recording' | 'file-picker' | 'external-share';
}

Regras:

- id deve ser um UUID.
- addedAt deve ser uma string ISO 8601 em UTC.
- relativePath deve ser relativo ao diretório privado da aplicação.
- storedFileName deve ser baseado no UUID, e não no nome escolhido pelo usuário.
- Nunca permitir que o nome informado pelo usuário defina um caminho de armazenamento.
- Sanitizar nomes usados durante a exportação.
- Impedir path traversal, como “../”.
- Não guardar o áudio em base64 dentro do JSON.
- Não guardar arquivos binários em localStorage ou IndexedDB.
- O JSON é a fonte principal dos metadados.
- Não utilizar SQLite nesta versão.

======================================================================
8. ESTRUTURA DE ARMAZENAMENTO
======================================================================

Utilize uma estrutura lógica equivalente a:

audio-library/
  index.json
  index.backup.json
  files/
    {uuid}.{ext}

Arquivos temporários:

cache/
  incoming/
    {uuid}.{ext}
  recordings/
    {uuid}.{ext}

Regras:

- Os áudios permanentes devem ser armazenados no diretório privado da aplicação.
- Outros aplicativos não devem acessar diretamente esse diretório.
- Arquivos compartilhados externamente devem ser copiados para um diretório temporário assim que forem recebidos.
- Nunca usar a URI externa como referência permanente.
- Depois que o usuário salvar, mover ou copiar o arquivo temporário para audio-library/files.
- Depois de salvar ou descartar, remover o arquivo temporário.
- Fazer limpeza de temporários abandonados na inicialização do aplicativo.
- Não carregar arquivos grandes completamente em memória.
- Realizar cópia por streaming ou por APIs nativas quando possível.
- Verificar espaço disponível e tratar falhas de escrita.

Salvamento transacional:

1. Validar nome e arquivo.
2. Criar UUID.
3. Copiar o áudio para um arquivo temporário interno.
4. Validar se a cópia foi concluída.
5. Mover o arquivo para a localização definitiva.
6. Atualizar o índice em memória.
7. Escrever um novo JSON temporário.
8. Validar o JSON temporário.
9. Substituir o index.json de forma atômica, quando suportado.
10. Confirmar o salvamento.
11. Em caso de falha, executar rollback e remover arquivos incompletos.

Antes de substituir index.json:

- Manter uma cópia válida em index.backup.json.
- Caso index.json esteja inválido na inicialização, tentar recuperar por index.backup.json.
- Se ambos estiverem inválidos, não apagar os arquivos de áudio automaticamente.
- Registrar o erro localmente e mostrar uma mensagem segura ao usuário.
- Criar uma rotina de reconciliação capaz de identificar:
  - Registro sem arquivo correspondente.
  - Arquivo órfão sem registro.
- Não apagar conteúdo automaticamente durante a reconciliação desta primeira versão.

======================================================================
9. SERVIÇOS E ARQUITETURA
======================================================================

Organize o projeto por responsabilidades.

Estrutura sugerida:

src/app/
  core/
    models/
      audio-item.model.ts
      audio-library-index.model.ts
    services/
      audio-repository.service.ts
      audio-player.service.ts
      audio-recorder.service.ts
      audio-file-picker.service.ts
      incoming-share.service.ts
      audio-share.service.ts
      audio-export.service.ts
      feedback.service.ts
    errors/
      audio-error.ts
  features/
    audio-list/
    audio-create/
    audio-detail/
  shared/
    components/
    pipes/
    utils/

Responsabilidades:

AudioRepositoryService:
- Inicializar diretórios.
- Ler e validar index.json.
- Salvar áudios.
- Listar metadados.
- Buscar áudio por ID.
- Resolver caminho local.
- Executar operações transacionais.
- Limpar temporários.
- Fazer reconciliação básica.

AudioPlayerService:
- Manter somente uma reprodução ativa.
- Expor estado de reprodução.
- Reproduzir, pausar, parar e liberar recursos.
- Converter caminhos internos para URLs seguras para a WebView.
- Tratar arquivos inexistentes ou não suportados.

AudioRecorderService:
- Solicitar permissão de microfone.
- Iniciar, parar e descartar gravação.
- Expor duração e estado.
- Retornar arquivo temporário e metadados.

AudioFilePickerService:
- Abrir o seletor nativo.
- Aceitar apenas áudio.
- Copiar o arquivo para o armazenamento temporário.
- Obter nome, MIME type, extensão e tamanho.

IncomingShareService:
- Receber eventos vindos do Android e do iOS.
- Normalizar os dados recebidos.
- Copiar o arquivo para o armazenamento temporário.
- Persistir uma importação pendente.
- Entregar o arquivo para a tela de cadastro.
- Evitar que o mesmo evento seja processado duas vezes.
- Funcionar em inicialização fria e quente.

AudioShareService:
- Compartilhar o arquivo usando a folha nativa do sistema.
- Informar MIME type correto.
- Conceder acesso temporário ao arquivo.
- Não expor caminho privado diretamente.

AudioExportService:
- Permitir que o usuário escolha o destino.
- Criar uma cópia com nome sanitizado.
- Preservar extensão e conteúdo original.
- Informar sucesso, cancelamento ou erro.

FeedbackService:
- Centralizar toasts, alertas, feedback tátil e feedback sonoro.
- Não reproduzir efeitos sonoros sobre um áudio que já esteja tocando.
- Respeitar modo silencioso e configurações do sistema.

As páginas não devem conhecer detalhes de URI, FileProvider, App Group, ContentResolver ou APIs nativas. Essas responsabilidades devem ficar nos serviços ou plugins nativos.

======================================================================
10. INTEGRAÇÃO NATIVA NO ANDROID
======================================================================

Registrar o aplicativo para receber um único arquivo de áudio compartilhado.

Adicionar no AndroidManifest.xml um intent-filter equivalente a:

- android.intent.action.SEND
- android.intent.category.DEFAULT
- MIME type audio/*

Tratar:

- Intent.EXTRA_STREAM.
- ClipData.
- content:// URIs.
- file:// apenas se recebido e permitido pela plataforma.
- FLAG_GRANT_READ_URI_PERMISSION.
- Inicialização pelo onCreate.
- Novos compartilhamentos pelo onNewIntent.

Fluxo:

1. Verificar se a intent contém exatamente um arquivo.
2. Validar MIME type.
3. Abrir o conteúdo com ContentResolver.
4. Obter nome e tamanho por OpenableColumns, quando disponíveis.
5. Copiar imediatamente o conteúdo para o cache privado do app.
6. Não depender da permissão temporária da URI depois da cópia.
7. Criar um registro de importação pendente.
8. Enviar o evento ao código Angular por meio de plugin Capacitor.
9. Navegar para a tela de cadastro com o áudio anexado.

Caso o usuário compartilhe vários arquivos:

- Não importar silenciosamente apenas o primeiro.
- Mostrar uma mensagem informando que esta versão aceita somente um áudio por vez.

Saída e compartilhamento:

- Utilizar FileProvider para compartilhar arquivos.
- Configurar paths de forma restrita.
- Conceder permissão temporária de leitura.
- Não usar file:// para compartilhar.
- Não expor todo o diretório interno.

Salvar cópia:

- Utilizar Storage Access Framework.
- Abrir ACTION_CREATE_DOCUMENT.
- Definir MIME type e nome sugerido.
- Copiar o áudio para a URI escolhida.
- Tratar cancelamento sem mostrar mensagem de erro.
- Não solicitar permissão ampla para todo o armazenamento.
- Não solicitar MANAGE_EXTERNAL_STORAGE.
- Evitar READ_EXTERNAL_STORAGE e WRITE_EXTERNAL_STORAGE quando as APIs modernas de URI forem suficientes.

Microfone:

- Declarar a permissão necessária.
- Solicitar em tempo de execução.
- Tratar negação temporária e permanente.

O código nativo Android deve estar em Kotlin.

======================================================================
11. INTEGRAÇÃO NATIVA NO IOS
======================================================================

Criar uma Share Extension real para receber arquivos de áudio.

Configurar:

- NSExtension.
- Activation Rule restrita a conteúdo de áudio.
- UTType.audio ou equivalente compatível com a versão mínima do iOS.
- App Group compartilhado entre o aplicativo principal e a extensão.
- Entitlements corretos nos dois targets.

Fluxo da Share Extension:

1. Identificar um único item de áudio recebido.
2. Carregar a URL ou representação do item.
3. Validar se o conteúdo pode ser lido.
4. Copiar o arquivo para o container do App Group.
5. Criar um pequeno manifesto JSON com os dados da importação pendente.
6. Finalizar corretamente o extensionContext.
7. Mostrar confirmação de que o áudio foi preparado.
8. Oferecer uma ação clara para abrir ou continuar no aplicativo principal quando isso for permitido por APIs públicas.
9. Não utilizar APIs privadas ou técnicas que possam causar rejeição na App Store.

Não presumir que a Share Extension pode forçar a abertura automática do aplicativo principal em todas as versões do iOS.

Quando a abertura direta não for oficialmente suportada:

- Concluir a cópia no App Group.
- Informar ao usuário que o áudio está pronto.
- Orientar o usuário a abrir o aplicativo.
- Ao abrir ou retornar ao app principal, detectar imediatamente a importação pendente.
- Mover o arquivo do App Group para o cache privado do app.
- Navegar automaticamente para /audios/novo.
- Apresentar o áudio já anexado.

O aplicativo principal deve verificar importações pendentes:

- Na inicialização.
- Ao voltar ao primeiro plano.
- Ao receber um deep link permitido.
- Antes de abrir a lista, quando aplicável.

Salvar cópia:

- Utilizar UIDocumentPickerViewController em modo de exportação ou uma API pública equivalente.
- Permitir que o usuário salve no app Arquivos, iCloud Drive ou provedor disponível.
- Tratar cancelamento sem erro.

Compartilhamento:

- Utilizar UIActivityViewController ou integração compatível.
- Compartilhar o arquivo com MIME type e extensão corretos.
- O WhatsApp deverá aparecer como destino quando instalado e compatível.
- Não depender diretamente do SDK do WhatsApp.

Microfone:

- Adicionar NSMicrophoneUsageDescription com texto claro em português.
- Solicitar permissão somente ao iniciar uma gravação.

O código nativo iOS e da Share Extension deve estar em Swift.

======================================================================
12. REPRODUÇÃO DE ÁUDIO
======================================================================

Criar uma camada única de reprodução.

Requisitos:

- Somente um áudio pode tocar por vez.
- Reproduzir.
- Pausar.
- Reiniciar quando o áudio terminar.
- Expor duração e posição atual quando disponíveis.
- Atualizar corretamente os botões nas telas.
- Não iniciar automaticamente ao abrir uma tela.
- Não reproduzir em segundo plano.
- Interromper e liberar recursos quando apropriado.
- Tratar interrupções do sistema.
- Não permitir sobreposição entre áudio reproduzido e som de feedback da interface.
- Usar Capacitor.convertFileSrc ou mecanismo seguro equivalente quando necessário.

Caso o codec não seja suportado:

- Não travar.
- Exibir “Este formato de áudio não pode ser reproduzido neste dispositivo.”
- Manter disponíveis as ações de compartilhar e salvar cópia, caso o arquivo esteja íntegro.

======================================================================
13. COMPARTILHAMENTO E EXPORTAÇÃO
======================================================================

O botão “Compartilhar” deve abrir a folha nativa de compartilhamento.

Não criar um botão que dependa exclusivamente do WhatsApp.

O comportamento esperado é:

- Android: abrir o seletor nativo de compartilhamento.
- iOS: abrir a folha de atividades.
- O WhatsApp ou outros aplicativos aparecerão quando instalados e aptos a receber o formato.
- O aplicativo de destino poderá precisar de internet, mas o AudioLocal não deve depender de internet para preparar o compartilhamento.

O botão “Salvar cópia” deve:

- Pedir ao usuário um local de destino.
- Sugerir um nome baseado no nome do áudio.
- Sanitizar caracteres inválidos.
- Preservar a extensão.
- Não mover nem alterar o arquivo original.
- Informar sucesso somente depois que a cópia terminar.
- Tratar cancelamento como cancelamento, não como erro.
- Tratar falta de espaço, destino indisponível e falhas de permissão.

======================================================================
14. INTERFACE E EXPERIÊNCIA DO USUÁRIO
======================================================================

O design deve ser simples, legível e adequado a pessoas com pouca familiaridade com tecnologia.

Diretrizes:

- Botões grandes.
- Textos claros e objetivos.
- Evitar ações representadas somente por ícones.
- Quando houver ícone, acompanhar com texto.
- Manter bastante espaço entre os elementos.
- Evitar menus escondidos para ações principais.
- Não colocar opções desnecessárias.
- Usar cores com bom contraste.
- Oferecer suporte ao tema claro e escuro do sistema.
- Respeitar as safe areas de Android e iOS.
- Suportar aumento de fonte configurado no dispositivo.
- Não cortar textos quando o tamanho da fonte aumentar.
- Utilizar estados visuais de pressionado, carregando, desabilitado, sucesso e erro.

Tamanhos mínimos:

- Área de toque de pelo menos 48dp no Android.
- Área de toque de pelo menos 44pt no iOS.
- Contraste mínimo recomendado de 4,5:1 para textos normais.

Acessibilidade:

- Adicionar labels para leitores de tela.
- Garantir ordem lógica de foco.
- Não depender somente de cor para comunicar estado.
- Informar quando um áudio começa, pausa, termina ou apresenta erro.
- Associar mensagens de validação aos respectivos campos.
- Usar atributos semânticos e ARIA apropriados no conteúdo web.
- Respeitar preferências de redução de movimento.

Feedback:

- Toda ação deve ter feedback visual.
- Ações principais concluídas podem ter feedback tátil.
- Usar som curto e discreto somente quando apropriado e permitido pelo sistema.
- Respeitar o modo silencioso.
- Não emitir som de clique durante a reprodução de um áudio.
- Não usar sons repetitivos em navegação comum.

======================================================================
15. MENSAGENS DE ERRO
======================================================================

Centralizar as mensagens e apresentá-las em português.

Cobrir pelo menos:

- “Informe um nome para o áudio.”
- “Selecione ou grave um áudio.”
- “Não foi possível ler este arquivo.”
- “O arquivo selecionado não é um áudio válido.”
- “Este formato de áudio não é suportado.”
- “A permissão do microfone foi negada.”
- “Não há espaço suficiente para salvar o áudio.”
- “Não foi possível salvar o áudio.”
- “Não foi possível reproduzir o áudio.”
- “Não foi possível compartilhar o áudio.”
- “Não foi possível salvar a cópia.”
- “O arquivo original não foi encontrado.”
- “Esta versão permite importar apenas um áudio por vez.”
- “Áudio não encontrado.”
- “Os dados locais não puderam ser carregados.”

Não exibir stack traces, caminhos internos ou detalhes técnicos ao usuário final.

Registrar detalhes técnicos somente em logs de desenvolvimento, sem dados sensíveis.

======================================================================
16. SEGURANÇA E PRIVACIDADE
======================================================================

O aplicativo deve:

- Armazenar os arquivos no sandbox privado.
- Não enviar dados para a internet.
- Não coletar dados de uso.
- Não acessar contatos, fotos, localização ou outros recursos desnecessários.
- Solicitar somente as permissões necessárias.
- Não manter permissões externas além do tempo necessário.
- Sanitizar nomes e extensões.
- Validar caminhos.
- Restringir o FileProvider.
- Não confiar em MIME type, extensão ou nome fornecidos por outro aplicativo sem validação.
- Não executar ou interpretar conteúdo recebido.
- Não incluir segredos no código.
- Não expor arquivos internos por URL pública permanente.

======================================================================
17. DESEMPENHO E CONFIABILIDADE
======================================================================

O aplicativo deve:

- Inicializar rapidamente.
- Ler apenas o JSON de metadados ao abrir a lista.
- Não carregar todos os áudios na memória.
- Copiar arquivos grandes em fluxo, evitando base64 sempre que possível.
- Cancelar operações corretamente quando a página for destruída.
- Remover listeners nativos quando não forem mais necessários.
- Evitar subscriptions órfãs.
- Evitar processamento duplicado de intents ou itens da Share Extension.
- Persistir importações pendentes antes de tentar navegar.
- Recuperar o fluxo após encerramento inesperado.
- Manter a interface responsiva durante cópias e salvamentos.
- Mostrar progresso indeterminado ou determinado em operações demoradas.

======================================================================
18. TESTES
======================================================================

Criar testes unitários para:

- Validação do nome.
- Sanitização de nomes de exportação.
- Criação de UUID e nome interno.
- Ordenação por data.
- Leitura e escrita do índice.
- Recuperação pelo backup.
- Rollback de salvamento.
- Detecção de arquivo ausente.
- Normalização de importações externas.
- Prevenção de processamento duplicado.
- Estado do player.
- Garantia de uma única reprodução ativa.

Criar testes de componentes para:

- Estado vazio da lista.
- Estado preenchido da lista.
- Validação da tela de cadastro.
- Botão de salvar desabilitado.
- Mudança de “Reproduzir” para “Pausar”.
- Navegação para detalhes.
- Tratamento de ID inexistente.

Preparar uma lista de testes manuais nativos para Android e iOS.

Cenários obrigatórios de validação:

1. Abrir o aplicativo pela primeira vez sem internet.
2. Gravar um áudio, salvar, fechar o app e abrir novamente.
3. Selecionar um MP3 ou M4A e salvar.
4. Receber um áudio compartilhado com o aplicativo fechado.
5. Receber um áudio compartilhado com o aplicativo aberto.
6. Compartilhar um áudio do aplicativo para outro aplicativo.
7. Salvar uma cópia em um local escolhido.
8. Negar a permissão do microfone.
9. Revogar a permissão do microfone depois de já ter usado o aplicativo.
10. Tentar importar um arquivo inválido.
11. Tentar importar vários arquivos.
12. Tentar salvar sem espaço disponível.
13. Remover manualmente um arquivo e abrir o respectivo registro.
14. Corromper o index.json e validar a recuperação pelo backup.
15. Reproduzir um áudio e iniciar outro.
16. Girar a tela ou colocar o aplicativo em segundo plano durante uma operação.
17. Aumentar o tamanho da fonte do sistema.
18. Testar com leitor de tela.
19. Testar Android em inicialização fria e por onNewIntent.
20. Testar o fluxo completo da Share Extension no iOS.

======================================================================
19. CRITÉRIOS DE ACEITE
======================================================================

A implementação será considerada concluída somente quando:

- O projeto compilar para Android e iOS.
- As três telas estiverem implementadas.
- O aplicativo funcionar sem conexão com a internet.
- Áudios gravados puderem ser salvos e reproduzidos.
- Áudios selecionados puderem ser salvos e reproduzidos.
- O Android receber arquivos audio/* por compartilhamento.
- O iOS possuir uma Share Extension funcional.
- Arquivos recebidos externamente forem copiados para armazenamento local.
- Uma importação pendente sobreviver ao fechamento do aplicativo.
- Os metadados persistirem após reinicialização.
- O compartilhamento enviar um arquivo acessível ao aplicativo de destino.
- “Salvar cópia” permitir escolher um destino.
- Apenas um áudio tocar por vez.
- Erros de permissão, formato, arquivo ausente e falta de espaço forem tratados.
- Nenhum áudio for armazenado em base64 dentro do JSON.
- Nenhuma URI externa temporária for usada como referência permanente.
- Não existirem chamadas de rede, backend ou autenticação.
- Não existirem TODOs ou implementações simuladas.
- Os testes unitários principais passarem.
- O README explicar toda a configuração necessária.

======================================================================
20. FORMATO DA ENTREGA
======================================================================

Organize a resposta na seguinte ordem:

1. Resumo da arquitetura e das decisões técnicas.
2. Lista das dependências utilizadas, com justificativa.
3. Estrutura completa de pastas e arquivos.
4. Comandos para criar, instalar e sincronizar o projeto.
5. Código Angular/Ionic.
6. Código dos serviços.
7. Código do plugin ou integração nativa Android.
8. Alterações completas do AndroidManifest.xml.
9. Configuração do FileProvider.
10. Código da Share Extension do iOS.
11. Configuração do App Group e entitlements.
12. Alterações necessárias no Info.plist.
13. Testes unitários e de componentes.
14. Checklist de testes manuais.
15. README com instruções para:
    - Instalação.
    - Execução web apenas para interface.
    - Execução no Android.
    - Execução no iOS.
    - Configuração de assinatura.
    - Configuração do App Group.
    - Teste de compartilhamento recebido.
    - Geração de builds.

Ao fornecer código:

- Indicar o caminho exato de cada arquivo.
- Fornecer o conteúdo completo dos arquivos importantes.
- Não omitir partes críticas com frases como “restante do código”.
- Não substituir integrações nativas por simulações.
- Garantir que imports e nomes sejam consistentes.
- Garantir que os comandos correspondam às dependências utilizadas.
- Explicar limitações reais das plataformas.
- Quando um comportamento não puder ser garantido por uma API pública, implementar o melhor fallback oficialmente suportado.