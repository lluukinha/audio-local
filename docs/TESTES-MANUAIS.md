# AudioLocal — Checklist de testes manuais nativos

Execute em pelo menos um dispositivo Android físico (Android 8+) e um iPhone físico
(iOS 15+). Emuladores/simuladores servem para a maioria dos itens, mas microfone,
compartilhamento entre apps e falta de espaço são mais confiáveis em dispositivos reais.

Marque cada item ao concluir.

## Cenários obrigatórios

- [ ] **1. Primeira abertura sem internet** — Ative o modo avião e abra o app pela
  primeira vez. A lista deve abrir vazia ("Nenhum áudio salvo"), sem erros e sem
  qualquer requisição de rede.
- [ ] **2. Gravar, salvar, reabrir** — Grave um áudio, salve com um nome, feche o
  app (removendo das apps recentes) e abra novamente. O áudio deve aparecer na
  lista com nome, data e duração, e deve reproduzir.
- [ ] **3. Selecionar MP3/M4A e salvar** — Use "Selecionar arquivo", escolha um
  MP3 ou M4A, confirme que o nome foi pré-preenchido com o nome original (sem
  extensão), salve e reproduza.
- [ ] **4. Compartilhamento com o app fechado** — Com o AudioLocal totalmente
  fechado, compartilhe um áudio do WhatsApp/gerenciador de arquivos para o
  AudioLocal. O app deve abrir na tela "Adicionar áudio" com o arquivo anexado.
  (No iOS: a Share Extension confirma a preparação; abra o app em seguida.)
- [ ] **5. Compartilhamento com o app aberto** — Repita o item 4 com o app aberto
  em cada tela (lista, cadastro, detalhes). Deve navegar para o cadastro com o
  arquivo anexado; se já houver arquivo anexado, deve pedir confirmação de
  substituição.
- [ ] **6. Compartilhar do app para outro app** — Na lista ou nos detalhes, toque
  em "Compartilhar" e envie para WhatsApp/e-mail. O destinatário deve conseguir
  reproduzir o arquivo.
- [ ] **7. Salvar cópia** — Toque em "Salvar cópia", escolha uma pasta (Android:
  seletor do sistema; iOS: app Arquivos), confirme que a cópia foi criada com o
  nome sugerido e que o original continua na biblioteca.
- [ ] **8. Negar permissão do microfone** — Na primeira gravação, negue a
  permissão. Deve aparecer "A permissão do microfone foi negada." com orientação
  e botão "Abrir configurações", sem travar a tela.
- [ ] **9. Revogar permissão depois do uso** — Conceda a permissão, grave, depois
  revogue nas configurações do sistema e tente gravar de novo. O app deve tratar
  a negação e oferecer o caminho para as configurações.
- [ ] **10. Importar arquivo inválido** — Tente compartilhar/selecionar um PDF ou
  imagem renomeada para .mp3 quando possível. Deve exibir "O arquivo selecionado
  não é um áudio válido." sem anexar nada.
- [ ] **11. Importar vários arquivos** — Selecione dois ou mais áudios em outro
  app e compartilhe com o AudioLocal. Deve exibir "Esta versão permite importar
  apenas um áudio por vez." (iOS: a extensão nem deve aparecer para múltiplos
  itens; se aparecer por variação do app de origem, deve mostrar a mensagem).
- [ ] **12. Salvar sem espaço disponível** — Em um dispositivo/emulador com
  armazenamento quase cheio, tente salvar. Deve exibir "Não há espaço suficiente
  para salvar o áudio." e não deixar arquivos pela metade (reabra o app e
  confira a lista).
- [ ] **13. Arquivo removido manualmente** — Com o app fechado, remova um arquivo
  de `audio-library/files` (via adb/Files em build de debug). Abra o registro:
  a lista não deve quebrar e a reprodução deve avisar "O arquivo original não
  foi encontrado."
- [ ] **14. index.json corrompido** — Em build de debug, corrompa o conteúdo de
  `audio-library/index.json` e abra o app. Os itens devem ser recuperados a
  partir de `index.backup.json`; nada deve ser apagado.
- [ ] **15. Reproduzir um e iniciar outro** — Reproduza um áudio na lista e toque
  em outro. O primeiro deve pausar; somente um toca por vez; o
  nome do item em reprodução muda de cor e a barra inferior mostra "Reproduzindo".
- [ ] **16. Rotação e segundo plano durante operação** — Gire a tela e leve o app
  para segundo plano durante gravação, salvamento e reprodução. A gravação é
  finalizada preservando o trecho; a reprodução pausa; o salvamento conclui sem
  duplicar registro.
- [ ] **17. Fonte grande do sistema** — Aumente o tamanho de fonte nas
  configurações do dispositivo. Nenhum texto deve ser cortado; botões crescem e
  quebram linha.
- [ ] **18. Leitor de tela** — Com TalkBack (Android) e VoiceOver (iOS), percorra
  as três telas. Botões devem anunciar rótulos claros; mudanças de reprodução
  são anunciadas; erros de validação são lidos junto ao campo.
- [ ] **19. Android: inicialização fria e onNewIntent** — Item 4 com o processo
  morto (`adb shell am force-stop com.lucasdev.audiolocal` antes) e item 5 com o
  app em segundo plano. Ambos devem anexar o áudio exatamente uma vez (sem
  duplicar ao girar a tela em seguida).
- [ ] **20. iOS: fluxo completo da Share Extension** — Compartilhe do app
  Arquivos/WhatsApp → extensão mostra "Áudio preparado!" → "Concluir" → abra o
  AudioLocal → deve navegar automaticamente para o cadastro com o áudio anexado.
  Repita sem abrir o app imediatamente (a pendência deve sobreviver a horas e a
  reinicializações do aparelho).

## Verificações complementares

- [ ] Sair do cadastro com alterações pede confirmação; "Descartar" limpa os
  temporários (confira `cache/incoming` e `cache/recordings` em build de debug).
- [ ] Duplo toque rápido em "Salvar áudio" cria apenas um registro.
- [ ] "Cortar" no cadastro: arraste as alças, ajuste com os botões, ouça o trecho e use-o.
  O cartão mostra a nova duração; "Cortar" de novo parte do áudio inteiro. Teste com
  uma gravação do app, um MP3 e um áudio do WhatsApp (Opus).
- [ ] "Cortar" nos detalhes: "Salvar como novo áudio" mantém o original e abre o novo;
  "Substituir o original" mantém nome e data, muda a duração e remove a transcrição;
  "Cancelar" não altera nada. Confira que o trecho salvo toca do início ao fim.
- [ ] A busca da lista encontra pelo nome, sem acentos, e por uma palavra dita em um
  áudio já transcrito (mostrando o trecho). O "x" limpa a busca.
- [ ] Dobrável aberto (ou tablet): a lista fica à esquerda e, ao tocar em um áudio, ele
  reproduz e os detalhes aparecem à direita. Fechar volta à lista sem parar o áudio;
  abrir com os detalhes na tela passa para a tela dividida. Na tela externa e em
  celulares comuns, inclusive deitados, nada muda.
- [ ] "Renomear" (no menu "⋯" da lista e nos detalhes) mostra o nome atual, recusa
  nome vazio e mantém o novo nome ao reabrir o app e ao compartilhar o arquivo.
- [ ] "Excluir" (no menu "⋯" da lista e nos detalhes) pede confirmação; "Cancelar" mantém o
  áudio. Ao confirmar, o áudio some da lista, a reprodução dele para e ele não
  volta ao reabrir o app.
- [ ] Cancelar o seletor de arquivo, o compartilhamento e o "Salvar cópia" não
  mostra mensagens de erro.
- [ ] Na primeira abertura, o app aparece em português se o aparelho estiver em
  português e em inglês nos demais idiomas. Escolher um idioma em Configurações
  muda as telas na hora e permanece ao reabrir o app.
- [ ] O tema segue o sistema até o usuário mudar "Modo escuro" em Configurações; a
  escolha vale em todas as telas e permanece ao reabrir o app.
- [ ] Em modo avião, "Transcrever" nos detalhes mostra o progresso e depois o texto,
  que continua lá ao reabrir o app. Teste um áudio em português e um em inglês, e
  anote o tempo que levou em relação à duração do áudio.
- [ ] "Cancelar" interrompe a transcrição; sair da tela não. Excluir o áudio durante a
  transcrição não mostra erro nem traz o áudio de volta.
- [ ] Transcreva um áudio de mais de 10 minutos e confira se o app não fecha por falta
  de memória. "Copiar texto" cola o texto em outro app.
- [ ] Nenhuma chamada de rede acontece (verifique com o app em modo avião durante
  todos os fluxos).
