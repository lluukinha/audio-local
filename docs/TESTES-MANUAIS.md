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
- [ ] **7. Negar permissão do microfone** — Na primeira gravação, negue a
  permissão. Deve aparecer "A permissão do microfone foi negada." com orientação
  e botão "Abrir configurações", sem travar a tela.
- [ ] **8. Revogar permissão depois do uso** — Conceda a permissão, grave, depois
  revogue nas configurações do sistema e tente gravar de novo. O app deve tratar
  a negação e oferecer o caminho para as configurações.
- [ ] **9. Importar arquivo inválido** — Tente compartilhar/selecionar um PDF ou
  imagem renomeada para .mp3 quando possível. Deve exibir "O arquivo selecionado
  não é um áudio válido." sem anexar nada.
- [ ] **10. Importar vários arquivos** — Selecione dois ou mais áudios em outro
  app e compartilhe com o AudioLocal. Deve exibir "Esta versão permite importar
  apenas um áudio por vez." (iOS: a extensão nem deve aparecer para múltiplos
  itens; se aparecer por variação do app de origem, deve mostrar a mensagem).
- [ ] **11. Salvar sem espaço disponível** — Em um dispositivo/emulador com
  armazenamento quase cheio, tente salvar. Deve exibir "Não há espaço suficiente
  para salvar o áudio." e não deixar arquivos pela metade (reabra o app e
  confira a lista).
- [ ] **12. Arquivo removido manualmente** — Com o app fechado, remova um arquivo
  de `audio-library/files` (via adb/Files em build de debug). Abra o registro:
  a lista não deve quebrar e a reprodução deve avisar "O arquivo original não
  foi encontrado."
- [ ] **13. index.json corrompido** — Em build de debug, corrompa o conteúdo de
  `audio-library/index.json` e abra o app. Os itens devem ser recuperados a
  partir de `index.backup.json`; nada deve ser apagado.
- [ ] **14. Reproduzir um e iniciar outro** — Reproduza um áudio na lista e toque
  em outro. O primeiro deve pausar; somente um toca por vez; o
  nome do item em reprodução muda de cor e a barra inferior mostra "Reproduzindo".
- [ ] **15. Rotação e segundo plano durante operação** — Gire a tela e leve o app
  para segundo plano durante gravação, salvamento e reprodução. A gravação é
  finalizada preservando o trecho; a reprodução pausa; o salvamento conclui sem
  duplicar registro.
- [ ] **16. Fonte grande do sistema** — Aumente o tamanho de fonte nas
  configurações do dispositivo. Nenhum texto deve ser cortado; botões crescem e
  quebram linha.
- [ ] **17. Leitor de tela** — Com TalkBack (Android) e VoiceOver (iOS), percorra
  as três telas. Botões devem anunciar rótulos claros; mudanças de reprodução
  são anunciadas; erros de validação são lidos junto ao campo.
- [ ] **18. Android: inicialização fria e onNewIntent** — Item 4 com o processo
  morto (`adb shell am force-stop com.lucasdev.audiolocal` antes) e item 5 com o
  app em segundo plano. Ambos devem anexar o áudio exatamente uma vez (sem
  duplicar ao girar a tela em seguida).
- [ ] **19. iOS: fluxo completo da Share Extension** — Compartilhe do app
  Arquivos/WhatsApp → extensão mostra "Áudio preparado!" → "Concluir" → abra o
  AudioLocal → deve navegar automaticamente para o cadastro com o áudio anexado.
  Repita sem abrir o app imediatamente (a pendência deve sobreviver a horas e a
  reinicializações do aparelho).

## Verificações complementares

- [ ] iOS: uma mensagem de voz do WhatsApp entra pelo menu Compartilhar e também pelo seletor de
  arquivos (salve-a antes em Arquivos). Depois de salva, ela toca inteira, com a voz normal e a
  duração certa, mostra a forma de onda, pode ser cortada e é compartilhada como .m4a.
- [ ] Sair do cadastro com alterações pede confirmação; "Descartar" limpa os
  temporários (confira `cache/incoming` e `cache/recordings` em build de debug).
- [ ] Duplo toque rápido em "Salvar áudio" cria apenas um registro.
- [ ] "Cortar" no cadastro: arraste as alças, ajuste com os botões, ouça o trecho e use-o.
  O cartão mostra a nova duração; "Cortar" de novo parte do áudio inteiro. Teste com
  uma gravação do app, um MP3 e um áudio do WhatsApp (Opus).
- [ ] "Cortar" nos detalhes: "Salvar como novo áudio" mantém o original e abre o novo;
  "Substituir o original" mantém nome e data e muda a duração;
  "Cancelar" não altera nada. Confira que o trecho salvo toca do início ao fim.
- [ ] A busca da lista encontra pelo nome, sem diferenciar acentos. O "x" limpa a busca.
- [ ] Com "Reproduzir ao tocar" desativado em Configurações, tocar em um áudio abre os
  detalhes sem reproduzir, e o botão à esquerda do "⋯" reproduz e pausa. Ativado, tocar
  reproduz e o botão some. A escolha permanece ao reabrir o app.
- [ ] Dobrável aberto (ou tablet): a lista fica à esquerda e, ao tocar em um áudio, ele
  reproduz e os detalhes aparecem à direita. Fechar volta à lista sem parar o áudio;
  abrir com os detalhes na tela passa para a tela dividida. Na tela externa e em
  celulares comuns, inclusive deitados, nada muda.
- [ ] Dobrável aberto (ou tablet): "Posição da lista" em Configurações troca os lados da
  lista e dos detalhes e permanece ao reabrir o app. Fechado, a opção não aparece.
- [ ] "Renomear" (no menu "⋯" da lista e nos detalhes) mostra o nome atual, recusa
  nome vazio e mantém o novo nome ao reabrir o app e ao compartilhar o arquivo.
- [ ] "Excluir" (no menu "⋯" da lista e nos detalhes) pede confirmação; "Cancelar" mantém o
  áudio. Ao confirmar, o áudio some da lista, a reprodução dele para e ele não
  volta ao reabrir o app.
- [ ] Cancelar o seletor de arquivo ou o compartilhamento não mostra mensagens de erro.
- [ ] Na primeira abertura, o app aparece em português se o aparelho estiver em
  português e em inglês nos demais idiomas. Escolher um idioma em Configurações
  muda as telas na hora e permanece ao reabrir o app.
- [ ] O tema segue o sistema até o usuário mudar "Modo escuro" em Configurações; a
  escolha vale em todas as telas e permanece ao reabrir o app.
- [ ] Nenhuma chamada de rede acontece (verifique com o app em modo avião durante
  todos os fluxos).
