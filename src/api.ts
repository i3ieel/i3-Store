// Backend da loja (mesmo servidor do site): catálogo vindo das releases do
// GitHub, estatísticas, avaliações/comentários/votos e APK com login.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { idToken } from './firebase';
import type { AppStats, Catalog, CatalogApp } from './types';

export const STORE_BASE = 'https://j3store.bieelsilva2020.workers.dev';
const CATALOG_CACHE_KEY = 'i3store:catalog:v1';

async function authHeaders(): Promise<Record<string, string>> {
  const t = await idToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

async function req(path: string, init: RequestInit = {}): Promise<any> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(await authHeaders()),
    ...((init.headers as Record<string, string>) ?? {}),
  };
  const res = await fetch(`${STORE_BASE}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data?.error || `http-${res.status}`);
    err.status = res.status;
    err.code = data?.error;
    throw err;
  }
  return data;
}

// Esqueleto honesto para quando nunca houve catálogo (primeira abertura sem
// internet): nomes/categorias conhecidos, mas NENHUMA versão inventada —
// available=false até o servidor responder.
const SKELETON: CatalogApp[] = [
  { id: 'minha-escala', name: 'Minha Escala', category: 'Produtividade', packageName: 'com.gabriel.minhasescala', repo: 'i3ieel/minha-escala', soon: false, featured: true, available: false, version: null, releasedAt: null, sizeBytes: null, releaseName: null, releaseNotes: null, apkName: null, apkUrl: null, downloadPath: null },
  { id: 'i3-store', name: 'i3-Store', category: 'Loja de aplicativos', packageName: 'com.gabriel.i3store', repo: 'i3ieel/i3-store', soon: false, featured: false, available: false, version: null, releasedAt: null, sizeBytes: null, releaseName: null, releaseNotes: null, apkName: null, apkUrl: null, downloadPath: null },
  { id: 'lista-de-compras', name: 'Lista de Compras', category: 'Utilidades', packageName: 'com.gabriel.listadecompras', repo: 'i3ieel/lista-de-compras', soon: false, featured: false, beta: true, prerelease: true, available: false, version: null, releasedAt: null, sizeBytes: null, releaseName: null, releaseNotes: null, apkName: null, apkUrl: null, downloadPath: null },
  { id: 'site-de-ofertas', name: 'Site de Ofertas', category: 'Compras', packageName: null, repo: null, soon: true, featured: false, available: false, version: null, releasedAt: null, sizeBytes: null, releaseName: null, releaseNotes: null, apkName: null, apkUrl: null, downloadPath: null },
];

export interface CatalogResult {
  catalog: Catalog;
  /** true quando veio do cache local / esqueleto (sem rede ou erro). */
  offline: boolean;
}

export async function loadCatalog(): Promise<CatalogResult> {
  try {
    const data = (await req('/api/catalog')) as Catalog;
    if (!data || !Array.isArray(data.apps)) throw new Error('bad-catalog');
    await AsyncStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(data)).catch(() => {});
    return { catalog: data, offline: false };
  } catch {
    try {
      const raw = await AsyncStorage.getItem(CATALOG_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as Catalog;
        if (Array.isArray(cached.apps)) return { catalog: cached, offline: true };
      }
    } catch {}
    return {
      catalog: { generatedAt: new Date().toISOString(), source: 'fallback', apps: SKELETON },
      offline: true,
    };
  }
}

/**
 * Estatísticas/avaliações. Com `fresh`, pede leitura sem o cache de 60s
 * do servidor (`fresh=1`) e com cache-bust na URL — usado logo depois
 * de publicar/apagar uma avaliação, quando o KV ainda pode devolver a
 * lista velha por consistência eventual.
 */
export const loadStats = (
  appId: string,
  opts?: { fresh?: boolean },
): Promise<AppStats> =>
  req(
    `/api/stats?app=${encodeURIComponent(appId)}` +
      (opts?.fresh ? `&fresh=1&_=${Date.now()}` : ''),
  );

/** Registra o aparelho para o aviso instantâneo de versão nova (push).
 *  Com login, o servidor liga o aparelho à conta; sem login, fica
 *  anônimo por aparelho. O servidor não regrava se nada mudou. */
export const registerPushToken = (token: string, platform: string, appVersion: string) =>
  req('/api/push/register', {
    method: 'POST',
    body: JSON.stringify({ token, platform, appVersion }),
  });

export const unregisterPushToken = (token: string) =>
  req('/api/push/register', { method: 'DELETE', body: JSON.stringify({ token }) });

/** Avaliação confirmada pelo servidor na resposta do POST. */
export interface PostedReview {
  id: string;
  name: string;
  photo: string;
  stars: number;
  text: string;
  createdAt: string;
  updatedAt: string;
  mine: true;
}

export const postReview = (
  app: string,
  stars: number,
  text: string,
): Promise<{ ok: true; review: PostedReview }> =>
  req('/api/review', { method: 'POST', body: JSON.stringify({ app, stars, text }) });

export const deleteReview = (
  app: string,
): Promise<{ ok: true; deleted: true; id: string }> =>
  req('/api/review', { method: 'DELETE', body: JSON.stringify({ app }) });

export const postReply = (app: string, reviewId: string, text: string, replyId?: string) =>
  req('/api/review/reply', {
    method: 'POST',
    body: JSON.stringify({ app, reviewId, text, ...(replyId ? { replyId } : {}) }),
  });

export const deleteReply = (app: string, replyId: string) =>
  req('/api/review/reply', { method: 'DELETE', body: JSON.stringify({ app, replyId }) });

export const postVote = (app: string, reviewId: string, vote: 'up' | 'down' | null) =>
  req('/api/review/vote', { method: 'POST', body: JSON.stringify({ app, reviewId, vote }) });

/** URL autenticada do APK: downloadPath do catálogo (conta 1 por conta). */
export function apkDownloadUrl(app: CatalogApp): string | null {
  if (app.downloadPath) {
    return app.downloadPath.startsWith('http')
      ? app.downloadPath
      : `${STORE_BASE}${app.downloadPath.startsWith('/') ? '' : '/'}${app.downloadPath}`;
  }
  if (app.available) return `${STORE_BASE}/api/apk?app=${encodeURIComponent(app.id)}`;
  return null;
}

export function friendlyApiError(e: any): string {
  const code = String(e?.code ?? e?.message ?? '');
  if (code.includes('login-required') || code.includes('invalid-login'))
    return 'Entre com sua conta Google para continuar.';
  if (code.includes('invalid-app'))
    return 'Este aplicativo ainda não aceita avaliações no servidor da loja.';
  if (code.includes('Network') || code.includes('network') || code.includes('fetch'))
    return 'Sem conexão com a internet. Confira a rede e tente de novo.';
  return 'Não consegui completar agora. Tente de novo em instantes.';
}
