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

## ⚠️ Firebase (login com Google): registrado, falta o SHA-1

O aplicativo Android `com.gabriel.i3store` (apelido i3-Store) foi
registrado em 2026-12-25 no projeto `calendario-de-escala-v1`, o
`google-services.json` está na raiz do projeto, ligado em
`expo.android.googleServicesFile` no `app.json`, e o `appId` em
`src/firebase.ts` já é o da i3-Store. O `webClientId` é o cliente web do
mesmo projeto.

Falta, antes de compilar:

1. Adicionar a impressão digital **SHA-1** da chave de assinatura da
   i3-Store nas configurações do aplicativo Android no Firebase Console.
2. Baixar o **`google-services.json` final** (ele passa a trazer também o
   cliente OAuth Android tipo 1), substituir o arquivo da raiz e subir.
   O `appId` não muda.

Sem o SHA-1, o login com Google mostra um erro amigável pedindo o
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
