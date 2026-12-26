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
  (`modules/installed-apps`, Kotlin + `PackageManager`, com
  `package.json` próprio e autolinking explícito em
  `package.json > expo.autolinking`) lê a versão instalada e abre o
  aplicativo — mesmo baixado fora da loja. O config plugin
  `plugins/withStoreQueries.js` declara `<queries>` com a assinatura
  de intent MAIN/LAUNCHER no manifesto: qualquer aplicativo
  inicializável fica visível para a loja, inclusive um futuro ainda
  não declarado em lugar nenhum, sem `QUERY_ALL_PACKAGES` (ampla
  demais). Ícone, textos e capturas de cada aplicativo vêm do
  catálogo do servidor (`iconUrl`/`tagline`/`about`/`safety`/`chip`/
  `screenshots`); `src/meta.ts` local é só reserva offline dos já
  conhecidos. Aplicativo novo entra só pelo catálogo do servidor
  (`CATALOG_APPS` no Worker), sem compilar a loja. Limite: aplicativo
  sem tela inicial (sem MAIN/LAUNCHER) não é detectado/aberto.
  Botão vira **OBTER** (não instalado), **ATUALIZAR** (versão nova no
  catálogo) ou **ABRIR** (atualizado). A compilação no GitHub Actions
  para se o módulo não resolver no autolinking ou se a classe
  `InstalledApps` não estiver no APK (a v1.0.4 saiu sem ela); se o
  módulo faltar numa compilação, o app registra no log e avisa em
  Informações do app, sem fingir que detectou.
- **Download com login**: baixa de `downloadPath` do catálogo com o token
  Firebase (1 download contado por conta, igual ao site), progresso real
  %/MB via `expo-file-system`, cancelar, e instalação pelo instalador do
  Android — que sempre pede a confirmação do usuário.
- **Avaliações**: `/api/stats`, `/api/review`, `/api/review/reply` e
  `/api/review/vote` do servidor da loja. Uma avaliação por perfil em cada
  aplicativo, com respostas, votos, filtros e ordenação. Ao publicar,
  a avaliação entra na tela a partir da resposta do POST (otimista
  confirmado) e a folha fecha na hora confiando no POST (que só
  responde após a escrita aceita) — sem o aviso falso de "lista não
  confirmou" que a espera pela consistência eventual do KV causava.
  Leituras frescas silenciosas em segundo plano (2/5/15/45s,
  `/api/stats?fresh=1`, sem o cache de 60s do servidor) só limpam o
  pendente quando o servidor já devolve a avaliação. Erro real do
  POST continua avisando sem fechar a folha nem perder o texto.
  Like/dislike são mãozinhas de contorno grosso desenhadas em vetor
  SVG (`react-native-svg`, referência do YouTube); ao votar, saltam,
  viram (flip) para o símbolo da festividade/estação do tema
  automático (árvore de Natal, fogos, máscara, ovo, bandeirinha,
  abóbora, sol, folha, floco, flor) com brilhos dourados ao redor e
  voltam preenchidas na cor do voto, respeitando "reduzir
  movimento". Apagar idem: some já e não ressuscita
  em leitura velha; sem avaliações o resumo de notas apenas zera
  animado (média 0,0, estrelas e barras vazias, 0 avaliações) sem
  sumir nem fazer a tela saltar, e fica o card "Ver todas as
  avaliações" — sempre curtinho (largura fixa), sem esticar largo
  ao apagar a última nem sem avaliações (v1.0.9). Avaliar é pelas estrelas no topo da página.
  Confirmações e avisos usam diálogo próprio estilizado no tema
  (`src/dialog.tsx`, fila imperativa `showConfirm`/`showInfo`,
  voltar do Android = cancelar) — nada do Alert cinza padrão.
  Navegação anima nos dois sentidos: página do aplicativo e
  Configurações deslizam ao abrir e ao voltar, subpáginas e abas
  deslizam na direção da navegação e folhas/janelas fecham
  animadas, sempre respeitando "reduzir movimento". Expansíveis
  (Segurança dos dados, Suporte, Seus aplicativos) animam seta e
  conteúdo juntos, na mesma duração, com o conteúdo numa cópia só
  medida dentro do container clipado (`AnimatedCollapse`, com
  `collapsable={false}` para o Android não achatar o container e
  perder o clip — era o texto vazando sobre a seção seguinte — e
  segurando a altura inicial se o toque vier antes da primeira
  medição, que era a primeira expansão grosseira).
- **Versão nova**: ao abrir, ao voltar e em conferência silenciosa com a
  loja aberta, compara instalado × catálogo e avisa por notificação, uma
  vez por versão. Atualizar qualquer aplicativo, inclusive a própria
  i3-Store, é só no card de nova versão da tela inicial (download com
  progresso real + instalação confirmada pelo Android) — nas
  Configurações não há mecanismo de atualização duplicado. Com
  versão nova da loja, a bolinha-guia dourada aparece no ícone
  Início da barra inferior para quem está na Conta; some quando
  atualizada. Informações do app mostra, ao lado do nome, um
  cardzinho pequeno só com o estado da versão (na mais recente /
  versão nova na tela inicial), versão instalada e desenvolvedor
  num subcard dentro do card do nome e, ao final, os
  cards Instagram Oficial e Facebook Oficial (selo verificado
  desenhado, "Em breve" dourado, toque abre diálogo avisando que as
  redes ainda não estão disponíveis — sem contas/links inventados). Recomendações na página de cada aplicativo são um
  carrossel dos outros aplicativos do catálogo, sem a própria
  i3-Store. O servidor recebe webhook do GitHub ao publicar release,
  atualiza o catálogo na hora e empurra push (Expo) para os aparelhos
  registrados; o aviso local continua como rede de segurança.
- **Conta**: card do perfil com sol/lua, engrenagem e ícone Power
  vermelho de sair (com a confirmação de sempre); "Seus aplicativos"
  mostra só o título, os ícones e a seta, sem a quantidade de
  instalados. A própria i3-Store não aparece na lista de aplicativos
  da tela inicial nem na busca (já está instalada); só o card de nova
  versão dela aparece ali quando houver atualização. Segurança dos dados fechado
  mostra só título e seta; a descrição só aparece aberto.
- **Personalização**: modo claro/escuro (sol/lua na Conta), temas festivos
  e de estação com versão clara e escura (automático: festividade da época,
  senão a estação do ano), plano de fundo do tema, predefinido ou foto da
  galeria com véu de legibilidade, e animações de tela por tema.

## Compilação

Manual pelo GitHub Actions (`.github/workflows/build-local.yml`,
`workflow_dispatch`): roda `tsc`, `expo prebuild` e compila com o Gradle
(`assembleRelease`), assinando com a keystore própria guardada nos secrets
(`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD`) — sem Expo/EAS e sem token. Confere o SHA-1 da
assinatura e sobe o artefato `i3-Store.apk`. Push comum não compila.

Local: `npm install`, `npx tsc --noEmit`, `npx expo-doctor`.

## Firebase (login com Google): registrado com SHA-1

O aplicativo Android `com.gabriel.i3store` (apelido i3-Store) foi
registrado em 2026-12-25 no projeto `calendario-de-escala-v1`, com a
impressão digital **SHA-1** da chave de assinatura adicionada no Firebase
Console. O `google-services.json` final (com cliente OAuth Android tipo 1
e web tipo 3) está na raiz do projeto, ligado em
`expo.android.googleServicesFile` no `app.json`, e o `appId` em
`src/firebase.ts` é o da i3-Store. O `webClientId` é o cliente web do
mesmo projeto.

`google-services.json` não é segredo e pode ir para o repositório.
Keystore e senhas, nunca.

## Estrutura

- `App.tsx` — início (destaque + Em breve discreto), buscar e conta ("Seus aplicativos" expansível), navegação e orquestração.
- `src/DetailScreen.tsx` — página do aplicativo + Detalhes (sobre, novidades em tópicos, dados do app), Suporte para apps com o card do GitHub dentro e recomendações em carrossel sem a i3-Store.
- `src/Reviews.tsx` — notas e avaliações: resumo com barras reais que zera animado sem sumir, carrossel de comentários, janela completa com filtros/ordenação, respostas e votos (identidades separadas por renderização).
- `src/DownloadSheet.tsx` — download com progresso real + instalação (fecha deslizando).
- `src/dialog.tsx` — diálogo de confirmação/aviso estilizado no tema (substitui o Alert padrão).
- `src/Gallery.tsx` — capturas em tela cheia com fade/escala (deslizar, pinçar, duplo toque); toque curto detectado no fim do toque para abrir de primeira dentro do carrossel aninhado.
- `src/api.ts` — catálogo (com cache offline), estatísticas e avaliações.
- `src/firebase.ts` — login com Google.
- `src/installed.ts` + `modules/installed-apps/` — detecção nativa (autolinking explícito + trava na compilação).
- `src/Settings.tsx` — Configurações, Personalização e Informações do app (atualizar a própria loja).
- `plugins/withStoreQueries.js` — `<queries>` + permissão de instalar.
