// Download/instalação compartilhado entre a tela inicial (card de nova
// versão) e a folha da página do aplicativo: um estado só por app, então
// nunca há dois downloads do mesmo arquivo nem progresso divergente.
// Progresso sempre de bytes reais escritos; cancelar apaga o parcial;
// instalar abre o instalador do Android (confirmação do usuário, sem
// instalação silenciosa).
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { useSyncExternalStore } from 'react';
import { apkDownloadUrl } from './api';
import { idToken } from './firebase';
import type { CatalogApp } from './types';

export type DownloadStage =
  | 'downloading' | 'ready' | 'installing' | 'error' | 'cancelled';

export interface DownloadState {
  stage: DownloadStage;
  written: number;
  total: number | null;
  error: string;
  fileUri: string | null;
  version: string | null;
}

const states = new Map<string, DownloadState>();
const tasks = new Map<string, FileSystem.DownloadResumable>();
const cancelled = new Set<string>();
const listeners = new Set<() => void>();
let snapshot: Record<string, DownloadState> = {};

function emit() {
  snapshot = Object.fromEntries(states);
  for (const fn of listeners) fn();
}

function set(appId: string, patch: Partial<DownloadState>) {
  const cur = states.get(appId) ?? {
    stage: 'downloading' as DownloadStage, written: 0, total: null,
    error: '', fileUri: null, version: null,
  };
  states.set(appId, { ...cur, ...patch });
  emit();
}

export function useDownloads(): Record<string, DownloadState> {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => snapshot,
  );
}

export function downloadState(appId: string): DownloadState | undefined {
  return states.get(appId);
}

/** Limpa o estado (ex.: versão já instalada, card some). */
export function clearDownload(appId: string) {
  if (!states.has(appId)) return;
  states.delete(appId);
  emit();
}

export async function startDownload(app: CatalogApp): Promise<void> {
  const cur = states.get(app.id);
  if (cur?.stage === 'downloading' || cur?.stage === 'installing') return;
  if (cur?.stage === 'ready' && cur.version === app.version) return;
  cancelled.delete(app.id);
  set(app.id, {
    stage: 'downloading', written: 0, total: app.sizeBytes,
    error: '', fileUri: null, version: app.version,
  });

  const url = apkDownloadUrl(app);
  if (!url || !FileSystem.cacheDirectory) {
    set(app.id, { stage: 'error', error: 'Este aplicativo ainda não tem arquivo para baixar.' });
    return;
  }
  const token = await idToken();
  if (!token) {
    set(app.id, { stage: 'error', error: 'Entre com sua conta Google para baixar.' });
    return;
  }
  const fileUri = `${FileSystem.cacheDirectory}${app.apkName || `${app.id}.apk`}`;
  set(app.id, { fileUri });
  let lastShown = -1;
  try {
    await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
    const task = FileSystem.createDownloadResumable(
      url,
      fileUri,
      { headers: { Authorization: `Bearer ${token}` } },
      ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
        if (cancelled.has(app.id)) return;
        const tot =
          totalBytesExpectedToWrite > 0 ? totalBytesExpectedToWrite : app.sizeBytes;
        if (
          totalBytesWritten - lastShown >= 64 * 1024 ||
          (tot !== null && totalBytesWritten >= tot)
        ) {
          lastShown = totalBytesWritten;
          set(app.id, { written: totalBytesWritten, total: tot });
        }
      },
    );
    tasks.set(app.id, task);
    const result = await task.downloadAsync();
    tasks.delete(app.id);
    if (cancelled.has(app.id)) return;
    if (!result) throw new Error('cancelled');
    if (result.status !== 200) throw new Error(`http-${result.status}`);
    const info = await FileSystem.getInfoAsync(fileUri);
    const size = info.exists && 'size' in info ? info.size : 0;
    if (!size || size < 100 * 1024) throw new Error('incomplete');
    if (app.sizeBytes && size !== app.sizeBytes) throw new Error('incomplete');
    set(app.id, { stage: 'ready', written: size, total: size, error: '' });
  } catch (e: any) {
    tasks.delete(app.id);
    await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
    if (cancelled.has(app.id)) return;
    const code = String(e?.message ?? '');
    set(app.id, {
      stage: 'error',
      error:
        code.includes('401') || code.includes('403')
          ? 'Sua sessão expirou. Entre de novo e tente outra vez.'
          : 'O download não terminou. Confira a internet e tente de novo.',
    });
  }
}

export async function cancelDownload(appId: string): Promise<void> {
  cancelled.add(appId);
  try {
    await tasks.get(appId)?.cancelAsync();
  } catch {}
  tasks.delete(appId);
  const fileUri = states.get(appId)?.fileUri;
  if (fileUri) {
    await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
  }
  set(appId, { stage: 'cancelled', written: 0, error: '' });
}

/** Abre o instalador do Android. Retorna false se não conseguiu abrir. */
export async function installDownload(app: CatalogApp): Promise<boolean> {
  const fileUri = states.get(app.id)?.fileUri;
  if (!fileUri) return false;
  set(app.id, { stage: 'installing', error: '' });
  try {
    const contentUri = await FileSystem.getContentUriAsync(fileUri);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      type: 'application/vnd.android.package-archive',
      flags: 1 | 268435456, // GRANT_READ_URI_PERMISSION | ACTIVITY_NEW_TASK
    });
    // O Android mostra a confirmação. Na própria i3-Store, ele fecha o
    // aplicativo ao atualizar; nos outros, ao voltar a loja relê o
    // instalado e o card some. Volta para "ready" para poder tocar de
    // novo se o usuário cancelar a instalação do sistema.
    set(app.id, { stage: 'ready' });
    return true;
  } catch {
    set(app.id, {
      stage: 'ready',
      error:
        'O Android não abriu o instalador. Na primeira vez ele pede permissão para a i3-Store instalar aplicativos — permita e toque em Instalar de novo.',
    });
    return false;
  }
}

export async function openInstallPermission(): Promise<void> {
  try {
    await IntentLauncher.startActivityAsync(
      IntentLauncher.ActivityAction.MANAGE_UNKNOWN_APP_SOURCES,
      { data: 'package:com.gabriel.i3store' },
    );
  } catch {}
}
