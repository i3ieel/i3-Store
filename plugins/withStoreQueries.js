// Config plugin local da i3-Store.
//
// Android 11+ esconde os outros aplicativos: para a loja enxergar se um
// aplicativo do catálogo está instalado (e qual a versão), o manifesto
// precisa declarar <queries> com os pacotes conhecidos. Também garante a
// permissão de instalar pacotes (o Android sempre pede a confirmação do
// usuário; nada instala em silêncio).
const { withAndroidManifest } = require('expo/config-plugins');

const PACKAGES = [
  'com.gabriel.minhasescala',
  'com.gabriel.i3store',
  'com.gabriel.listadecompras',
  // futuros aplicativos do catálogo entram aqui quando ganharem pacote
];

function withStoreQueries(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;

    // <queries><package android:name="..."/></queries> (idempotente)
    manifest.queries = manifest.queries ?? [{}];
    const queries = manifest.queries[0];
    queries.package = queries.package ?? [];
    for (const pkg of PACKAGES) {
      if (!queries.package.some((p) => p.$ && p.$['android:name'] === pkg)) {
        queries.package.push({ $: { 'android:name': pkg } });
      }
    }

    // REQUEST_INSTALL_PACKAGES (idempotente)
    manifest['uses-permission'] = manifest['uses-permission'] ?? [];
    const perm = 'android.permission.REQUEST_INSTALL_PACKAGES';
    if (!manifest['uses-permission'].some((p) => p.$ && p.$['android:name'] === perm)) {
      manifest['uses-permission'].push({ $: { 'android:name': perm } });
    }

    return cfg;
  });
}

module.exports = withStoreQueries;
