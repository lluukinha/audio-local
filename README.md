# AudioLocal

Biblioteca pessoal de áudios, 100% offline, para Android e iOS.

Grave pelo microfone, selecione arquivos do dispositivo ou receba áudios
compartilhados por outros aplicativos (WhatsApp, Telegram, gerenciadores de
arquivos), salve com um nome, reproduza, compartilhe e exporte cópias — tudo
armazenado no sandbox privado do aplicativo, sem backend, sem conta, sem
internet e sem coleta de dados.

- **Identificador:** `com.lucasdev.audiolocal`
- **Rotas:** `/audios` (lista) · `/audios/novo` (cadastro) · `/audios/:id` (detalhes) · `/configuracoes`
- **Dobráveis abertos e tablets:** lista e detalhes lado a lado (`LayoutService`, os dois
  lados da tela com 600 px ou mais); nesse caso `/audios/:id` abre em `/audios`
- **Especificação completa:** [`docs/ESPECIFICACAO.md`](docs/ESPECIFICACAO.md)
- **Checklist de testes manuais:** [`docs/TESTES-MANUAIS.md`](docs/TESTES-MANUAIS.md)

---

## 1. Arquitetura e decisões técnicas

### Visão geral

| Camada | Tecnologia |
| --- | --- |
| Interface | Ionic 8 + Angular 20 (componentes standalone, signals, TypeScript strict) |
| Ponte nativa | Capacitor 8 |
| Nativo Android | Kotlin (plugin local no próprio app) |
| Nativo iOS | Swift (plugin local + Share Extension) |
| Estado | Angular Signals (sem NgRx/RxJS complexo — estado local e simples) |
| Reprodução | `HTMLAudioElement` único, via `Capacitor.convertFileSrc` |
| Persistência | Arquivos no sandbox + `index.json` validado com backup (sem SQLite) |

### Decisões principais

1. **Plugin Capacitor local (`AudioLocalNative`)** — Nenhum plugin oficial cobre
   ao mesmo tempo: recebimento de compartilhamento, gravação nativa em M4A/AAC,
   seletor restrito a áudio com cópia por streaming e exportação via seletor de
   destino do sistema. Em vez de somar 4 dependências de terceiros, o projeto
   traz um plugin local em Kotlin e Swift, registrado dentro do próprio app
   (sem pacote npm separado), com fallback web apenas para desenvolvimento da
   interface no navegador. Contrato TypeScript em
   `src/app/core/native/audio-local-native.definitions.ts`.

2. **Gravação nativa (MediaRecorder/AVAudioRecorder) em vez de MediaRecorder web**
   — garante M4A/AAC em ambas as plataformas (formato amplamente suportado,
   inclusive pelo WhatsApp), evita as inconsistências do `MediaRecorder` da
   WebView (webm/opus no Android, suporte variável no iOS) e trata interrupções
   do sistema (chamadas) emitindo o evento `recordingInterrupted` com o trecho
   parcial.

3. **Salvamento transacional com backup** — o áudio é copiado para um arquivo de
   preparação, validado por tamanho, movido ao destino definitivo; o índice novo
   é escrito em `index.tmp.json`, relido e validado, o índice anterior vira
   `index.backup.json` e só então o `index.json` é substituído. Qualquer falha
   dispara rollback (arquivos e índice temporário removidos). Na inicialização,
   um índice corrompido é recuperado pelo backup; se ambos estiverem inválidos,
   nada é apagado (o corrompido é preservado como `index.corrupted.json` e o
   erro registrado em `error.log` local, sem dados sensíveis).

4. **Importação pendente persistida antes de navegar** — o nativo copia o áudio
   compartilhado imediatamente para o cache privado e grava um manifesto
   `pending-import.json`. A importação sobrevive ao encerramento do processo e
   nunca depende da URI externa temporária. A deduplicação usa `importId`
   (manifesto consumido no nativo + conjunto de IDs processados no JS).

5. **Reprodução única global** — `AudioPlayerService` mantém no máximo um
   `HTMLAudioElement` ativo (lista, detalhes e prévia do cadastro compartilham a
   mesma camada), libera recursos ao trocar de tela e pausa ao ir para segundo
   plano. Apenas metadados são carregados ao abrir a lista; o arquivo é aberto
   sob demanda.

6. **Segurança** — o nome digitado nunca define caminho físico
   (`storedFileName` = UUID); caminhos relativos são validados contra path
   traversal em TS e no nativo; o FileProvider Android expõe somente
   `audio-library/files/`; nomes de exportação são sanitizados; a permissão
   `INTERNET` foi removida do Android e a única permissão solicitada é a do
   microfone, em tempo de execução, ao iniciar uma gravação.

7. **Transcrição no aparelho** — o `TranscriptionService` decodifica o áudio para
   mono em 16 kHz e o entrega a um Web Worker, que roda o Whisper Base sem rede.
   O áudio é cortado nas pausas, em trechos de até 30 s; o idioma é detectado no
   primeiro trecho com fala; trechos de silêncio, música ou ruído são ignorados.
   O texto fica no campo `transcription` do índice. Uma transcrição por vez, de
   áudios de até 1 hora. O modelo e o runtime (cerca de 95 MB) ficam em
   `src/assets/transcricao/`, fora do git, e vão dentro do app.

8. **Corte** — o mesmo painel atende o cadastro e os detalhes; o corte em si é nativo
   (`trimAudio`) e sempre gera um M4A/AAC novo no cache, sem tocar na origem. No
   cadastro, o áudio inteiro é mantido até salvar, para refazer o corte. Nos detalhes,
   o usuário escolhe entre um novo áudio e substituir o original; ao substituir, o
   arquivo antigo só é apagado depois que o índice aponta para o novo, e a
   transcrição, que era do áudio inteiro, é removida.

### Estrutura de armazenamento

```
<dados privados>/audio-library/
  index.json            # fonte principal dos metadados (schemaVersion 1)
  index.backup.json     # último índice válido anterior
  files/{uuid}.{ext}    # áudios permanentes

<cache privado>/
  pending-import.json   # manifesto de importação pendente (nativo)
  incoming/{uuid}.{ext} # temporários de seleção/compartilhamento
  recordings/{uuid}.{ext} # temporários de gravação
```

Temporários abandonados são limpos na inicialização (preservando importação
pendente). Datas são armazenadas em UTC ISO 8601 e exibidas no fuso local em
`dd/MM/yyyy, HH:mm`.

---

## 2. Dependências e justificativa

| Dependência | Versão | Justificativa |
| --- | --- | --- |
| `@ionic/angular` | ^8 | Componentes de UI acessíveis, tema claro/escuro do sistema, empacotados localmente (sem CDN). |
| `@angular/*` | 20.3.x | Framework com standalone components, signals e strict mode. |
| `@capacitor/core` / `@capacitor/cli` | 8.4.x | Ponte nativa estável e compatível com Ionic 8/Angular 20. |
| `@capacitor/android` / `@capacitor/ios` | 8.x | Plataformas nativas. |
| `@capacitor/filesystem` | 8.1.x | Leitura/escrita do índice, cópia/movimentação por streaming nativo (sem base64 nas plataformas nativas). |
| `@capacitor/share` | 8.0.x | Folha nativa de compartilhamento (FileProvider no Android, UIActivityViewController no iOS). |
| `@capacitor/app` | 8.1.x | Ciclo de vida (voltar ao primeiro plano → verificar importação pendente; segundo plano → pausar/parar). |
| `@capacitor/haptics` | 8.0.x | Feedback tátil nas ações principais. |
| `@capacitor/keyboard`, `@capacitor/status-bar` | 8.x | Instalados pelo template Ionic; comportamento padrão de teclado/status bar. |
| `@huggingface/transformers` | 4.3.2 | Transcrição no aparelho com o Whisper Base (ONNX/WebAssembly), dentro de um Web Worker. |
| `androidx.media3:media3-transformer` | 1.8.0 | Corte de áudio no Android (no iOS, `AVAssetExportSession`). |
| Plugin local `AudioLocalNative` | (no app) | Compartilhamento recebido, gravação M4A/AAC, corte, seletor de áudio, salvar cópia, espaço livre, abrir configurações. Sem dependência de terceiros. |

Sem Cordova, sem analytics, sem fontes/ícones remotos (Ionicons registrados
localmente via `addIcons`).

---

## 3. Estrutura de pastas (fonte)

```
src/app/
  core/
    models/          audio-item.model.ts, audio-library-index.model.ts
    errors/          audio-error.ts
    i18n/            mensagens.{pt,en}.ts (textos por idioma) + mensagens.ts (idioma atual)
    native/          audio-local-native.{definitions,web}.ts + registro/token
    transcription/   worker do Whisper, corte do áudio em trechos e mensagens
    services/        transcription, audio-repository, audio-player, audio-recorder,
                     audio-file-picker, incoming-share, audio-share,
                     audio-export, feedback, filesystem (wrapper)
  features/
    audio-list/      /audios
    audio-create/    /audios/novo (+ recorder-panel modal + guard de saída)
    audio-detail/    /audios/:id
  shared/
    pipes/           audioDate, duracao, tamanhoArquivo
    utils/           name-validation, file-name.utils, uuid, source-label
  testing/           fakes para testes (filesystem em memória, plugin falso)

android/app/src/main/java/com/lucasdev/audiolocal/
  MainActivity.kt
  plugin/AudioLocalNativePlugin.kt

ios/App/App/
  AudioLocalNativePlugin.swift, MainViewController.swift, App.entitlements
ios/App/ShareExtension/
  ShareViewController.swift, Info.plist, ShareExtension.entitlements
```

---

## 4. Instalação

Pré-requisitos gerais: **Node.js 20+** e npm.

```bash
npm install
npm run build          # gera www/
npx cap sync           # copia www/ e configura os projetos nativos
```

O projeto foi criado com `ionic start` (template blank, `--type=angular-standalone`)
e `npx cap add android` / `npx cap add ios` — os projetos nativos já estão no
repositório; os comandos acima bastam após clonar.

`npm start` e `npm run build` preparam antes os arquivos da transcrição: na primeira
vez baixam o modelo (cerca de 80 MB, com versão e SHA-256 fixos) e copiam o runtime
do `node_modules`. Ao usar `ng serve` ou `ng build` direto, rode antes
`npm run transcricao:preparar`; sem esses arquivos o app funciona, mas "Transcrever"
mostra um erro.

## 5. Execução web (apenas interface)

```bash
npm start              # http://localhost:4200
```

No navegador o plugin nativo usa um fallback (MediaRecorder do navegador,
`<input type="file">`, download como "salvar cópia") e o armazenamento usa o
shim IndexedDB do Filesystem — serve **somente para desenvolver e demonstrar a
interface**. Os fluxos reais de compartilhamento, gravação M4A e exportação
existem apenas nas plataformas nativas.

## 6. Execução no Android

Pré-requisitos: Android Studio (ou SDK + JDK 21), dispositivo/emulador API 24+.

```bash
npm run build
npx cap sync android
npx cap open android   # abre no Android Studio → Run
# ou, por linha de comando:
cd android && .\gradlew assembleDebug
adb install app\build\outputs\apk\debug\app-debug.apk
```

Observações:

- O código nativo está em Kotlin (`MainActivity.kt` registra o plugin local).
- A permissão `INTERNET` foi removida (o app é offline). Para usar
  **live reload** (`ionic cap run android -l --external`) adicione-a
  temporariamente ao `AndroidManifest.xml`.

## 7. Execução no iOS

Pré-requisitos: macOS com Xcode 15+, conta Apple Developer (para dispositivo
físico). O projeto usa Swift Package Manager (não há CocoaPods).

```bash
npm run build
npx cap sync ios
npx cap open ios       # abre App.xcodeproj no Xcode
```

No Xcode: selecione o target **App**, defina seu Team em *Signing &
Capabilities* e execute. O plugin local (`AudioLocalNativePlugin.swift`) e o
`MainViewController` já estão integrados ao target e ao storyboard.

### 7.1 Criar o target da Share Extension (uma única vez)

O código da extensão está pronto em `ios/App/ShareExtension/`, mas o target
precisa ser criado no Xcode (targets não podem ser adicionados por CLI):

1. **File → New → Target… → Share Extension**.
   - Product Name: `ShareExtension`
   - Language: Swift · Embed in Application: `App`
   - Bundle Identifier resultante: `com.lucasdev.audiolocal.ShareExtension`
   - Não ative "Include UI Extension"/storyboard se oferecido.
2. Apague os arquivos gerados pelo template (`ShareViewController.swift` e
   `MainInterface.storyboard`, se criado) **do target novo**.
3. Arraste para o grupo `ShareExtension` (marcando o target ShareExtension):
   - `ios/App/ShareExtension/ShareViewController.swift`
4. Substitua o `Info.plist` do target pelo conteúdo de
   `ios/App/ShareExtension/Info.plist` (regra de ativação restrita a **um único
   item de áudio** e `NSExtensionPrincipalClass` apontando para o
   `ShareViewController` — a extensão não usa storyboard).
5. Em *Build Settings* do target ShareExtension, defina
   `iOS Deployment Target = 15.0`.

### 7.2 Configurar o App Group (obrigatório para o compartilhamento)

1. No portal da Apple (ou pelo próprio Xcode), registre o grupo
   **`group.com.lucasdev.audiolocal`**.
2. No Xcode, target **App** → *Signing & Capabilities* → **+ Capability →
   App Groups** → marque `group.com.lucasdev.audiolocal`
   (o arquivo `App/App.entitlements` já está referenciado no projeto).
3. Repita no target **ShareExtension**, usando
   `ios/App/ShareExtension/ShareExtension.entitlements` como referência.
4. Os dois targets devem usar o **mesmo Team** de assinatura.

Se o App Group não estiver configurado nos dois targets, a extensão exibirá
"Não foi possível preparar o áudio" — é o sintoma clássico dessa configuração
ausente.

### 7.3 Como o fluxo de compartilhamento funciona no iOS

A Share Extension copia o áudio para o container do App Group, grava um
manifesto e confirma ("Áudio preparado!"). **Uma Share Extension não pode abrir
o aplicativo principal por API pública** — por isso a extensão orienta o
usuário a abrir o AudioLocal. Ao abrir (ou voltar ao primeiro plano), o app
detecta a pendência, move o arquivo para seu cache privado e navega
automaticamente para `/audios/novo` com o áudio anexado. A pendência sobrevive
a fechamento do app e reinicialização do aparelho.

## 8. Configuração de assinatura

- **Android:** gere uma keystore (`keytool -genkeypair -v -keystore audiolocal.keystore -alias audiolocal -keyalg RSA -keysize 2048 -validity 10000`)
  e configure `signingConfigs` em `android/app/build.gradle` (ou use
  *Build → Generate Signed App Bundle/APK* no Android Studio). Não versionar a
  keystore nem senhas.
- **iOS:** assinatura automática pelo Xcode (Team nos dois targets). Para
  distribuição, crie profiles que incluam o App Group.

## 9. Testar o compartilhamento recebido

**Android**

1. App fechado (`adb shell am force-stop com.lucasdev.audiolocal`): compartilhe
   um áudio do WhatsApp/Files → escolha "AudioLocal" → o app abre no cadastro
   com o arquivo anexado.
2. App aberto/em segundo plano: repita — o evento chega por `onNewIntent`.
3. Vários arquivos: selecione 2+ áudios e compartilhe → mensagem "Esta versão
   permite importar apenas um áudio por vez."

**iOS**

1. Compartilhe um áudio no app Arquivos/Voice Memos → "AudioLocal" na folha de
   compartilhamento → "Áudio preparado!" → Concluir → abra o AudioLocal → o
   cadastro abre com o áudio anexado.
2. Repita sem abrir o app imediatamente; a pendência persiste.

## 10. Testes automatizados

```bash
npm test                                        # modo watch (Chrome)
npx ng test --watch=false --browsers=ChromeHeadless   # execução única
```

189 testes (unitários + componentes) cobrem: validação de nome, sanitização de
exportação, UUID/nome interno, ordenação por data, leitura/escrita do índice,
recuperação por backup, rollback do salvamento, detecção de arquivo ausente,
reconciliação, normalização de importações, deduplicação de eventos, estado do
player, reprodução única, estados da lista, validação do cadastro, botão salvar
desabilitado, alternância Reproduzir/Pausar, navegação, ID
inexistente, renomeação,
exclusão, corte, busca, tema claro/escuro, idioma e transcrição (com um worker simulado; o modelo
real só é exercitado no app).

## 11. Geração de builds

```bash
# Web (usada pelos empacotamentos nativos)
npm run build

# Android — APK de debug / AAB de release
cd android
.\gradlew assembleDebug
.\gradlew bundleRelease   # exige signingConfig configurado

# iOS — pelo Xcode
npx cap open ios          # Product → Archive → Distribute
```

Antes de qualquer build nativo, rode `npm run build && npx cap sync`.

## 12. Limitações reais das plataformas (e fallbacks adotados)

- **iOS não permite que a Share Extension abra o app principal** por API
  pública. Fallback oficial: copiar para o App Group, informar o usuário e
  detectar a pendência na abertura/retorno ao primeiro plano (implementado).
- **Android pode manter o `MediaRecorder` gravando em segundo plano**, mas o
  requisito proíbe gravação/reprodução em segundo plano: ao perder o foco o app
  finaliza a gravação preservando o trecho parcial e pausa a reprodução.
- **Corte**: a precisão é de cerca de 0,05 s (0,25 s em AMR). No iOS, formatos que o
  sistema não lê, como Opus em OGG, não podem ser cortados. No navegador o resultado
  é WAV, só para demonstração.
- **Formatos**: não há transcodificação na importação. Se o codec não for suportado pelo
  dispositivo, o app informa "Este formato de áudio não pode ser reproduzido
  neste dispositivo." e mantém compartilhar/salvar cópia disponíveis.
- **Web é apenas demonstração da interface** — o shim IndexedDB do Filesystem é
  usado no navegador; nas plataformas nativas nenhum binário vai para
  localStorage/IndexedDB nem para o JSON (sem base64).
- **Transcrição**: o WebView só permite uma thread de WebAssembly, então o tempo
  depende do processador do aparelho. O texto pode conter erros, principalmente em
  nomes próprios, ruído e fala sobreposta. Trocas de idioma no mesmo áudio não são
  detectadas.
- **Espaço em disco**: a checagem prévia usa margem de 1 MB e, além dela, toda
  falha de escrita é tratada com rollback e mensagem "Não há espaço suficiente
  para salvar o áudio."
