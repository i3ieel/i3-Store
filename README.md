# i3-Store

Loja oficial dos aplicativos do Gabriel, em aplicativo nativo Android
(React Native + Expo SDK 58). Mesma conta Google, mesmos downloads contados
e mesmas avaliações/comentários da loja no site
(<https://j3store.bieelsilva2020.workers.dev/>).

## Como funciona

- **Catálogo ao vivo**: versão, data, tamanho, notas de lançamento e APK de
  cada aplicativo vêm de `GET /api/catalog` no servidor da loja, que busca a
  release *latest* de cada repositório no GitHub
  (`i3ieel/minha-escala`, `i3ieel/i3-store`). Nada de versão escrita à mão no
  aplicativo. Sem internet, usa o último catálogo guardado e avisa que pode
  estar desatualizado.
- **Instalado de verdade**: módulo nativo local
  (`modules/installed-apps`, Kotlin + `PackageManager`) lê a versão
  instalada e abre o aplicativo. O config plugin
  `plugins/withStoreQueries.js` declara os `<queries>` dos pacotes do
  catálogo e a permissão `REQUEST_INSTALL_PACKAGES` no manifesto.
  Botão vira **OBTER** (não instalado), **ATUALIZAR** (versão nova no
  catálogo) ou **ABRIR** (atualizado).
- **Download com login**: baixa de `downloadPath` do catálogo com o token
  Firebase (1 download contado por conta, igual ao site), progresso real
  %/MB via `expo-file-system`, cancelar, e instalação pelo instalador do
  Android — que sempre pede a confirmação do usuário.
- **Avaliações**: `/api/stats`, `/api/review`, `/api/review/reply` e
  `/api/review/vote` do servidor da loja. Uma avaliação por perfil em cada
  aplicativo, com respostas, votos, filtros e ordenação.
- **Versão nova**: ao abrir e ao voltar ao aplicativo, compara instalado ×
  catálogo e avisa por notificação local, uma vez por versão. Sem push
  remoto.

## Compilação

Manual pelo GitHub Actions (`.github/workflows/build-local.yml`,
`workflow_dispatch`): roda `tsc`, `expo prebuild` e compila com o Gradle
(`assembleRelease`), assinando com a keystore própria guardada nos secrets
(`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD`) — sem Expo/EAS e sem token. Confere o SHA-1 da
assinatura e sobe o artefato `i3-Store.apk`. Push comum não compila.

Local: `npm install`, `npx tsc --noEmit`, `npx expo-doctor`.

## ⚠️ Passo pendente: Firebase (login com Google)

O código de login está pronto (mesmo projeto `calendario-de-escala-v1` e
mesmo `webClientId` do Minha Escala), mas o aplicativo Android novo ainda
precisa ser registrado:

1. No [Firebase Console](https://console.firebase.google.com/), projeto
   **calendario-de-escala-v1** → **Adicionar aplicativo → Android**.
2. Pacote: `com.gabriel.i3store`.
3. Impressão digital **SHA-1** da chave de assinatura (a mesma mostrada na
   etapa "Verify signature fingerprint" da compilação).
4. Baixar o **`google-services.json`** e colocar na raiz deste projeto.
5. No `app.json`, em `expo.android`, adicionar
   `"googleServicesFile": "./google-services.json"`.
6. Atualizar o `appId` em `src/firebase.ts` para o do novo aplicativo
   Android (vem no `google-services.json`).

Sem esse passo, o login com Google mostra um erro amigável pedindo o
cadastro (não quebra o aplicativo); navegar, ver estatísticas e abrir
aplicativos instalados funciona. `google-services.json` não é segredo e
pode ir para o repositório. Keystore e senhas, nunca.

## Estrutura

- `App.tsx` — início/buscar/conta, navegação e orquestração.
- `src/DetailScreen.tsx` — página escura do aplicativo.
- `src/Reviews.tsx` — avaliações, comentários, respostas e votos.
- `src/DownloadSheet.tsx` — download com progresso real + instalação.
- `src/Gallery.tsx` — capturas em tela cheia (deslizar, pinçar, duplo toque).
- `src/api.ts` — catálogo (com cache offline), estatísticas e avaliações.
- `src/firebase.ts` — login com Google.
- `src/installed.ts` + `modules/installed-apps/` — detecção nativa.
- `plugins/withStoreQueries.js` — `<queries>` + permissão de instalar.
