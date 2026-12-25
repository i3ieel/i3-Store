// Detecção de instalado/versão/abrir via módulo nativo local
// (modules/installed-apps). Se o módulo não estiver na compilação
// (aconteceu na v1.0.4: o APK saiu sem a classe InstalledApps e a loja
// mostrava OBTER para aplicativo já instalado), NÃO falhamos em
// silêncio: registramos no log e a tela Informações do app avisa de
// forma discreta. A própria i3-Store é exceção honesta: ela está
// rodando, logo está instalada, na versão embutida (app.json).
import InstalledApps from '../modules/installed-apps';
import type { ActionKind, CatalogApp, InstalledInfo } from './types';
import { cmpVersion } from './utils';
import { CURRENT_VERSION } from './whatsnew';

export const nativeAvailable = !!InstalledApps;

if (!nativeAvailable) {
  console.warn(
    '[i3-Store] Módulo nativo InstalledApps ausente nesta compilação: ' +
      'a detecção de aplicativos instalados está indisponível. ' +
      'Confira o autolinking de modules/installed-apps antes de publicar.',
  );
}

export const STORE_PACKAGE = 'com.gabriel.i3store';

const notInstalled: InstalledInfo = {
  installed: false, versionName: null, versionCode: null,
};

export async function getInstalled(packageName: string | null): Promise<InstalledInfo> {
  if (!packageName) return notInstalled;
  if (InstalledApps) {
    try {
      const info = await InstalledApps.getPackageInfo(packageName);
      if (info.installed || packageName !== STORE_PACKAGE) return info;
      // A própria loja rodando sem se enxergar: cai para a versão
      // embutida abaixo em vez de fingir que não está instalada.
    } catch (e) {
      console.warn('[i3-Store] getPackageInfo falhou para', packageName, e);
      if (packageName !== STORE_PACKAGE) return notInstalled;
    }
  }
  if (packageName === STORE_PACKAGE) {
    return { installed: true, versionName: CURRENT_VERSION, versionCode: null };
  }
  return notInstalled;
}

export async function refreshInstalled(
  apps: CatalogApp[],
): Promise<Record<string, InstalledInfo>> {
  const out: Record<string, InstalledInfo> = {};
  await Promise.all(
    apps.map(async (a) => {
      out[a.id] = await getInstalled(a.packageName);
    }),
  );
  return out;
}

export async function openInstalledApp(packageName: string | null): Promise<boolean> {
  if (!packageName || !InstalledApps) return false;
  try {
    return await InstalledApps.openApp(packageName);
  } catch {
    return false;
  }
}

export type { ActionKind } from './types';

/** OBTER / ATUALIZAR / ABRIR conforme instalado x versão do catálogo. */
export function actionFor(app: CatalogApp, info: InstalledInfo | undefined): ActionKind {
  if (app.soon) return 'soon';
  if (!app.available || !app.version) return 'unavailable';
  // A própria i3-Store: instalada por definição (está rodando); a
  // comparação é com a versão embutida, mesmo sem o módulo nativo.
  if (app.id === 'i3-store') {
    return cmpVersion(app.version, CURRENT_VERSION) > 0 ? 'update' : 'open';
  }
  if (info?.installed) {
    if (info.versionName && cmpVersion(app.version, info.versionName) > 0) return 'update';
    return 'open';
  }
  return 'get';
}

/** Há versão nova da própria i3-Store no catálogo? (bolinha-guia) */
export function storeHasUpdate(store: CatalogApp | null | undefined): boolean {
  return !!store?.available && !!store.version &&
    cmpVersion(store.version, CURRENT_VERSION) > 0;
}

export const ACTION_LABEL: Record<ActionKind, string> = {
  get: 'OBTER',
  update: 'ATUALIZAR',
  open: 'ABRIR',
  soon: 'EM BREVE',
  unavailable: 'INDISPONÍVEL',
};
