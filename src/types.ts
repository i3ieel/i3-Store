// Contrato do /api/catalog (servidor da loja busca a release latest do
// GitHub; versão/data/tamanho/notas/APK nunca são texto fixo no app).
/** Item da galeria do catálogo: imagem ou vídeo com poster. */
export interface CatalogMedia {
  type: 'image' | 'video';
  src: string;
  poster?: string | null;
  caption?: string;
  /** Largura/altura (ex.: 1.778 = 16:9); ausente = retrato padrão. */
  aspect?: number | null;
}

export interface CatalogApp {
  id: string;
  name: string;
  category: string;
  packageName: string | null;
  repo: string | null;
  soon: boolean;
  featured: boolean;
  /** Aplicativo em beta: catálogo aceita prerelease e mostra selo BETA. */
  beta?: boolean;
  prerelease?: boolean;
  available: boolean;
  version: string | null;
  releasedAt: string | null;
  sizeBytes: number | null;
  releaseName: string | null;
  releaseNotes: string | null;
  apkName: string | null;
  apkUrl: string | null;
  downloadPath: string | null;
  // Apresentação vinda do servidor (catálogo): aplicativo futuro entra
  // com ícone/textos/capturas sem nova versão da loja. Campos ausentes
  // em catálogo antigo/cache: a loja cai para o texto local conhecido
  // ou para iniciais honestas, nunca inventa.
  iconUrl?: string | null;
  tagline?: string | null;
  about?: string | null;
  safety?: string | null;
  chip?: string | null;
  iconBg?: string | null;
  iconLabel?: string | null;
  screenshots?: string[];
  /** Galeria completa (imagem + vídeo); screenshots é o subconjunto
   *  de imagens para compatibilidade com catálogos/lojas antigas. */
  media?: CatalogMedia[];
  tags?: string[];
  categoryDetail?: string | null;
}

export interface Catalog {
  generatedAt: string;
  source: 'github' | 'cache' | 'stale' | 'fallback';
  apps: CatalogApp[];
}

export interface InstalledInfo {
  installed: boolean;
  versionName: string | null;
  versionCode: number | null;
}

export interface Reply {
  id: string;
  name: string;
  photo: string;
  text: string;
  createdAt: string;
  updatedAt: string;
  edited: boolean;
  mine: boolean;
}

export interface Review {
  id: string;
  name: string;
  photo: string;
  stars: number;
  text: string;
  createdAt: string;
  updatedAt: string;
  edited: boolean;
  mine: boolean;
  helpfulUp: number;
  helpfulDown: number;
  myVote: 'up' | 'down' | null;
  replies: Reply[];
}

export interface AppStats {
  app: string;
  downloads: number;
  confirmedDownloads?: number;
  ratingAvg: number;
  ratingCount: number;
  reviews: Review[];
}

export type ActionKind = 'get' | 'update' | 'open' | 'soon' | 'unavailable';

/** Resultado de reler as estatísticas (verificação pós-publicar/apagar). */
export interface StatsReloadResult {
  stats: AppStats | null;
  /** O servidor já devolve a minha avaliação confirmada (mesma nota/texto). */
  mineConfirmed: boolean;
  /** O servidor já não devolve avaliação minha (apagada de verdade). */
  mineAbsent: boolean;
}
