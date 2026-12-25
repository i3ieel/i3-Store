// Detecção de instalado/versão/abrir via módulo nativo local
// (modules/installed-apps). Sem o módulo (Expo Go), trata como não
// instalado — nunca finge que detectou.
import InstalledApps from '../modules/installed-apps';
import type { CatalogApp, InstalledInfo } from './types';
import { cmpVersion } from './utils';

export const nativeAvailable = !!InstalledApps;

export async function getInstalled(packageName: string | null): Promise<InstalledInfo> {
  if (!packageName || !InstalledApps) {
    return { installed: false, versionName: null, versionCode: null };
  }
  try {
    return await InstalledApps.getPackageInfo(packageName);
  } catch {
    return { installed: false, versionName: null, versionCode: null };
  }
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
import type { ActionKind } from './types';

/** OBTER / ATUALIZAR / ABRIR conforme instalado x versão do catálogo. */
export function actionFor(app: CatalogApp, info: InstalledInfo | undefined): ActionKind {
  if (app.soon) return 'soon';
  if (!app.available || !app.version) return 'unavailable';
  if (info?.installed) {
    if (info.versionName && cmpVersion(app.version, info.versionName) > 0) return 'update';
    return 'open';
  }
  return 'get';
}

export const ACTION_LABEL: Record<ActionKind, string> = {
  get: 'OBTER',
  update: 'ATUALIZAR',
  open: 'ABRIR',
  soon: 'EM BREVE',
  unavailable: 'INDISPONÍVEL',
};
