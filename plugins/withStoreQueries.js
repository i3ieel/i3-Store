// Config plugin local da i3-Store.
//
// Android 11+ esconde os outros aplicativos (visibilidade de pacotes).
// Em vez de declarar pacote por pacote — o que obrigava compilar a loja
// de novo a cada aplicativo novo no catálogo — declaramos a assinatura
// de intent MAIN/LAUNCHER: todo aplicativo inicializável (com ícone na
// tela inicial, como todos os do Gabriel) fica visível para a loja,
// inclusive os que ainda nem existem. Assim um aplicativo futuro entra
// só pelo catálogo do servidor e a loja já detecta se está instalado,
// lê a versão instalada (OBTER/ATUALIZAR/ABRIR) e abre pelo intent de
// lançamento, sem nova versão da loja.
//
// Não usamos QUERY_ALL_PACKAGES: é permissão ampla demais (enxergaria
// até aplicativo sem tela inicial) e a assinatura MAIN/LAUNCHER resolve
// o caso da loja. Limite honesto: um aplicativo futuro SEM tela
// inicial (sem MAIN/LAUNCHER) não seria detectado/aberto por aqui —
// mas aplicativo de loja, para o Gabriel abrir, sempre tem tela inicial.
//
// Também garante a permissão de instalar pacotes (o Android sempre
// pede a confirmação do usuário; nada instala em silêncio).
const { withAndroidManifest } = require('expo/config-plugins');

const MAIN = 'android.intent.action.MAIN';
const LAUNCHER = 'android.intent.category.LAUNCHER';

function withStoreQueries(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;

    // <queries><intent><action MAIN/><category LAUNCHER/></intent></queries>
    // (idempotente; remove declarações antigas pacote a pacote, que a
    // assinatura genérica substitui)
    manifest.queries = manifest.queries ?? [{}];
    const queries = manifest.queries[0];
    delete queries.package;
    queries.intent = queries.intent ?? [];
    const hasLauncherIntent = queries.intent.some(
      (i) =>
        (i.action ?? []).some((a) => a.$ && a.$['android:name'] === MAIN) &&
        (i.category ?? []).some((c) => c.$ && c.$['android:name'] === LAUNCHER),
    );
    if (!hasLauncherIntent) {
      queries.intent.push({
        action: [{ $: { 'android:name': MAIN } }],
        category: [{ $: { 'android:name': LAUNCHER } }],
      });
    }

    // Permissões: REQUEST_INSTALL_PACKAGES sim; QUERY_ALL_PACKAGES
    // nunca (ampla demais, ver comentário no topo).
    manifest['uses-permission'] = (manifest['uses-permission'] ?? []).filter(
      (p) => !(p.$ && p.$['android:name'] === 'android.permission.QUERY_ALL_PACKAGES'),
    );
    const perm = 'android.permission.REQUEST_INSTALL_PACKAGES';
    if (!manifest['uses-permission'].some((p) => p.$ && p.$['android:name'] === perm)) {
      manifest['uses-permission'].push({ $: { 'android:name': perm } });
    }

    return cfg;
  });
}

module.exports = withStoreQueries;
