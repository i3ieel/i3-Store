// Página do aplicativo estilo loja, no tema (claro/escuro/festivo):
// voltar no topo (sem compartilhar no topo — ele fica no botão ao lado
// do principal), estatísticas reais, Avaliação do app (estrelas são o
// caminho para avaliar), Suporte para apps expansível (desenvolvedor,
// e-mail e o card Gabriel no GitHub dentro dele), Sobre este app
// abrindo Detalhes (onde ficam as novidades da versão), capturas,
// Notas e avaliações, Segurança dos dados e, no fim, "Você também
// pode gostar": carrossel com os outros aplicativos do catálogo, sem
// a própria i3-Store. Detalhes desliza por cima e volta para a mesma
// rolagem.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Dimensions, Image, Linking, Pressable, ScrollView, Share,
  StyleSheet, Text, View,
} from 'react-native';
import { STORE_BASE, loadCatalog, loadStats, type PostedReview } from './api';
import {
  ActionButton, AppIcon, BackButton, CircleArrow, Expandable, PressScale,
  Stars, isReducedMotion,
} from './components';
import type { CloudUser } from './firebase';
import { Gallery } from './Gallery';
import { actionFor, refreshInstalled } from './installed';
import { metaOf } from './meta';
import { Reviews } from './Reviews';
import { useTheme, type Palette } from './theme';
import type {
  ActionKind, AppStats, CatalogApp, InstalledInfo, Review, StatsReloadResult,
} from './types';
import { fmtDate, fmtMB, parseReleaseNotes } from './utils';

const { width: SCREEN_W } = Dimensions.get('window');
const SHOT_W = 150;
const SHOT_GAP = 12;
// Card de recomendação: um pouco mais fininho que na prévia aprovada
// (~74% da tela), mostrando a bordinha do próximo no carrossel.
const REC_W = Math.round(Math.min(252, SCREEN_W * 0.64));
const REC_GAP = 12;
// Janela em que a avaliação confirmada pelo POST (ou a apagada) é
// mesclada sobre leituras ainda velhas do KV (consistência eventual
// + cache de 60s do servidor). Depois disso, vale só o servidor.
const PENDING_MERGE_MS = 5 * 60 * 1000;

const ACTION_TITLE: Record<ActionKind, string> = {
  get: 'Obter',
  update: 'Atualizar',
  open: 'Abrir',
  soon: 'Em breve',
  unavailable: 'Indisponível',
};

/**
 * Captura tocável do carrossel.
 *
 * BUG corrigido (v1.0.1): a foto não abria no primeiro toque, só no
 * segundo. O único caminho era o onPress de um Pressable dentro de um
 * ScrollView horizontal com snap, aninhado no ScrollView vertical da
 * página: no Android esse toque é consumido para assentar/parar o
 * carrossel e o responder do Pressable é cancelado — o onPress nunca
 * dispara; no segundo toque, já assentado, abria. Não havia overlay nem
 * estado bloqueando. Correção: detectar o toque curto e parado no
 * onTouchEnd (que chega mesmo com o cancelamento do responder),
 * ignorando arrastos (deslocamento ou duração grandes), manter o
 * onPress para acessibilidade com deduplicação, e alinhar os pontos
 * de encaixe às posições reais das fotos.
 */
function ShotThumb({
  item, index, total, onOpen,
}: {
  item: import('./meta').GalleryMedia;
  index: number;
  total: number;
  onOpen: (i: number) => void;
}) {
  // Retrato (apps) mantém 150x300; paisagem (jogo/vídeo) fica mais
  // larga e baixa, sem cortar a cena no cover.
  const wide = !!item.aspect && item.aspect > 1.2;
  const thumbW = wide ? Math.round(190 * Math.min(item.aspect!, 1.9)) : SHOT_W;
  const thumbH = wide ? 190 : 300;
  const { C } = useTheme();
  const styles = useMemo(() => makeStyles(C, false), [C]);
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const scale = useState(() => new Animated.Value(1))[0];
  const press = (v: number) =>
    Animated.spring(scale, {
      toValue: v, useNativeDriver: true, speed: 45, bounciness: 0,
    }).start();
  return (
    <Pressable
      onPress={() => onOpen(index)}
      onTouchStart={(e) => {
        const t = e.nativeEvent;
        touch.current = { x: t.pageX, y: t.pageY, t: Date.now() };
        if (!isReducedMotion()) press(0.97);
      }}
      onTouchEnd={(e) => {
        press(1);
        const start = touch.current;
        touch.current = null;
        if (!start) return;
        const t = e.nativeEvent;
        const moved = Math.hypot(t.pageX - start.x, t.pageY - start.y);
        if (moved < 14 && Date.now() - start.t < 600) onOpen(index);
      }}
      onTouchCancel={() => {
        touch.current = null;
        press(1);
      }}
      accessibilityRole="button"
      accessibilityLabel={
        item.type === 'video'
          ? `Assistir ao vídeo ${index + 1} de ${total}: ${item.caption}`
          : `Captura de tela ${index + 1} de ${total}`
      }
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <Image
          source={item.image}
          style={[styles.shot, { width: thumbW, height: thumbH }]}
          resizeMode="cover"
        />
        {item.type === 'video' ? (
          <View style={styles.shotPlay} pointerEvents="none">
            <View style={styles.shotPlayCircle}>
              <Text style={styles.shotPlayGlyph}>▶</Text>
            </View>
            <View style={styles.shotVideoTag}>
              <Text style={styles.shotVideoTagTxt}>VÍDEO</Text>
            </View>
          </View>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

export function DetailScreen({
  app, installed, user, onBack, onAction, onRequireLogin, onSearchChip,
  registerBack, catalogApps, installedMap, onOpenApp,
}: {
  app: CatalogApp;
  installed: InstalledInfo | undefined;
  user: CloudUser | null;
  onBack: () => void;
  onAction: (app: CatalogApp) => void;
  onRequireLogin: () => void;
  /** Chip tocado: busca na loja por aquele termo. */
  onSearchChip?: (term: string) => void;
  /** Registra o voltar interno (Detalhes) para o voltar do Android. */
  registerBack?: (fn: (() => boolean) | null) => void;
  /** Catálogo completo p/ recomendações (sem ele, busca sozinho). */
  catalogApps?: CatalogApp[];
  /** Instalados por id p/ recomendações (sem ele, detecta sozinho). */
  installedMap?: Record<string, InstalledInfo>;
  /** Recomendação tocada: abre a página daquele aplicativo. */
  onOpenApp?: (app: CatalogApp) => void;
}) {
  const { C, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(C, isDark), [C, isDark]);
  const meta = metaOf(app);
  const [stats, setStats] = useState<AppStats | null>(null);
  const [statsError, setStatsError] = useState(false);
  const [gallery, setGallery] = useState<number | null>(null);
  const [formRequest, setFormRequest] = useState<{ stars: number | null; nonce: number } | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Estrelas do topo em rascunho: animam em cascata ao tocar e só viram
  // nota ao salvar no card; fechar/cancelar sem salvar reverte.
  const [draftStars, setDraftStars] = useState<number | null>(null);
  const lastGalleryOpen = useRef(0);
  const reviewsBackRef = useRef<(() => boolean) | null>(null);
  const scrollRef = useRef<any>(null);
  const action = actionFor(app, installed);
  const mine = stats?.reviews.find((r) => r.mine) ?? null;

  /* ---------- Recomendações: outros apps do catálogo ---------- */
  const [localApps, setLocalApps] = useState<CatalogApp[] | null>(null);
  const [localInstalled, setLocalInstalled] = useState<Record<string, InstalledInfo>>({});
  useEffect(() => {
    if (catalogApps) return;
    let alive = true;
    loadCatalog()
      .then(({ catalog }) => { if (alive) setLocalApps(catalog.apps); })
      .catch(() => {});
    return () => { alive = false; };
  }, [catalogApps]);
  const allApps = catalogApps ?? localApps ?? [];
  // Recomendações: os outros aplicativos do catálogo, crescendo com
  // ele — mas nunca a própria i3-Store (a loja dentro da loja não faz
  // sentido) nem o aplicativo já aberto.
  const others = useMemo(
    () => allApps.filter((a) => a.id !== app.id && a.id !== 'i3-store'),
    [allApps, app.id],
  );
  const [recIndex, setRecIndex] = useState(0);
  useEffect(() => { setRecIndex(0); }, [app.id]);
  useEffect(() => {
    if (installedMap || others.length === 0) return;
    let alive = true;
    refreshInstalled(others)
      .then((map) => { if (alive) setLocalInstalled(map); })
      .catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [installedMap, others.map((a) => a.id).join(',')]);
  const installedOf = (a: CatalogApp) => (installedMap ?? localInstalled)[a.id];

  // Entrada da página quem anima é a camada do App (desliza da
  // direita ao abrir e volta deslizando ao sair — ir e voltar com a
  // mesma suavidade). Aqui dentro, só a TROCA de aplicativo pela
  // recomendação anima (deslize lateral leve + fade, do topo limpo),
  // sem somar duas animações na primeira abertura.
  const enter = useState(() => new Animated.Value(1))[0];
  const firstAppRef = useRef(true);
  useEffect(() => {
    setDetailsOpen(false);
    setGallery(null);
    setDraftStars(null);
    setFormRequest(null);
    scrollRef.current?.scrollTo({ x: 0, y: 0, animated: false });
    if (firstAppRef.current) {
      firstAppRef.current = false;
      enter.setValue(1);
      return;
    }
    enter.setValue(isReducedMotion() ? 1 : 0);
    Animated.timing(enter, {
      toValue: 1,
      duration: isReducedMotion() ? 0 : 280,
      useNativeDriver: true,
    }).start();
  }, [enter, app.id]);

  // Detalhes: deslize lateral por cima (a página continua montada atrás,
  // então a rolagem é a mesma ao voltar).
  const detailsX = useState(() => new Animated.Value(SCREEN_W))[0];
  const detailsOpenRef = useRef(false);
  const openDetails = useCallback(() => {
    detailsOpenRef.current = true;
    setDetailsOpen(true);
    detailsX.setValue(isReducedMotion() ? 0 : SCREEN_W);
    Animated.timing(detailsX, {
      toValue: 0, duration: isReducedMotion() ? 0 : 300, useNativeDriver: true,
    }).start();
  }, [detailsX]);
  const closeDetails = useCallback(() => {
    detailsOpenRef.current = false;
    Animated.timing(detailsX, {
      toValue: SCREEN_W, duration: isReducedMotion() ? 0 : 260, useNativeDriver: true,
    }).start(({ finished }) => { if (finished) setDetailsOpen(false); });
  }, [detailsX]);

  // Voltar do Android fecha a camada de cima antes da página: Detalhes
  // ou a janela completa de comentários (galeria e folhas são Modals e
  // já fecham só a camada deles).
  useEffect(() => {
    registerBack?.(() => {
      if (detailsOpenRef.current) { closeDetails(); return true; }
      if (reviewsBackRef.current?.()) return true;
      return false;
    });
    return () => registerBack?.(null);
  }, [registerBack, closeDetails]);

  // Toque numa estrela: a folha abre NA HORA já com a nota certa (a
  // cascata acontece dentro da folha). Antes havia um atraso de
  // 470ms esperando a cascata do topo — tocar de novo nesse intervalo
  // ou rolar a página fazia parecer que não funcionou de primeira.
  const pickStars = useCallback((n: number) => {
    setDraftStars(n);
    setFormRequest({ stars: n, nonce: Date.now() });
  }, []);

  // Abre a galeria uma vez por toque (onTouchEnd + onPress deduplicados).
  const openGallery = useCallback((i: number) => {
    const now = Date.now();
    if (now - lastGalleryOpen.current < 400) return;
    lastGalleryOpen.current = now;
    setGallery(i);
  }, []);

  /* ----- Avaliação salva de primeira (otimista confirmado) -----
   * Causa do bug: o POST era aceito, mas a releitura única caía no
   * cache de 60s do servidor / na consistência eventual do KV e
   * mostrava a lista velha — parecia que não salvou. Correção: a
   * avaliação entra na tela a partir da resposta do POST e continua
   * mesclada sobre leituras velhas até o servidor devolvê-la (a
   * verificação com leituras frescas fica em Reviews). O mesmo vale
   * ao apagar: a apagada não "ressuscita" numa leitura velha. */
  const pendingMineRef = useRef<{ review: Review; at: number } | null>(null);
  const deletedMineRef = useRef<{ id: string; at: number } | null>(null);
  const statsRef = useRef<AppStats | null>(null);
  useEffect(() => { statsRef.current = stats; }, [stats]);

  const recompute = useCallback((s: AppStats): AppStats => {
    const ratingCount = s.reviews.length;
    const ratingAvg = ratingCount
      ? Math.round((s.reviews.reduce((sum, r) => sum + r.stars, 0) / ratingCount) * 10) / 10
      : 0;
    return { ...s, ratingCount, ratingAvg };
  }, []);

  const withMine = useCallback(
    (s: AppStats, review: Review): AppStats =>
      recompute({
        ...s,
        reviews: [review, ...s.reviews.filter((r) => !r.mine && r.id !== review.id)],
      }),
    [recompute],
  );

  const withoutMine = useCallback(
    (s: AppStats, id: string): AppStats =>
      recompute({ ...s, reviews: s.reviews.filter((r) => !r.mine && r.id !== id) }),
    [recompute],
  );

  /** POST confirmou: a avaliação aparece já, sem esperar o KV. */
  const applyConfirmedReview = useCallback(
    (posted: PostedReview) => {
      deletedMineRef.current = null;
      const prev = statsRef.current;
      const previous = prev?.reviews.find((r) => r.mine) ?? null;
      const review: Review = {
        id: posted.id,
        name: posted.name,
        photo: posted.photo,
        stars: posted.stars,
        text: posted.text,
        createdAt: posted.createdAt,
        updatedAt: posted.updatedAt,
        edited: posted.createdAt !== posted.updatedAt,
        mine: true,
        // Votos/respostas existentes continuam valendo ao editar.
        helpfulUp: previous?.helpfulUp ?? 0,
        helpfulDown: previous?.helpfulDown ?? 0,
        myVote: previous?.myVote ?? null,
        replies: previous?.replies ?? [],
      };
      pendingMineRef.current = { review, at: Date.now() };
      if (prev) setStats(withMine(prev, review));
    },
    [withMine],
  );

  /** DELETE confirmou: some já e não volta numa leitura velha. */
  const applyDeletedReview = useCallback(
    (id: string) => {
      pendingMineRef.current = null;
      deletedMineRef.current = { id, at: Date.now() };
      setStats((prev) => (prev ? withoutMine(prev, id) : prev));
    },
    [withoutMine],
  );

  const reload = useCallback(
    async (opts?: { fresh?: boolean }): Promise<StatsReloadResult> => {
      try {
        const raw = await loadStats(app.id, opts);
        setStatsError(false);
        let merged = raw;
        const serverMine = raw.reviews.find((r) => r.mine) ?? null;
        const pending = pendingMineRef.current;
        let mineConfirmed = false;
        if (pending && Date.now() - pending.at < PENDING_MERGE_MS) {
          mineConfirmed =
            !!serverMine &&
            serverMine.stars === pending.review.stars &&
            serverMine.text === pending.review.text &&
            serverMine.updatedAt >= pending.review.updatedAt;
          if (mineConfirmed) pendingMineRef.current = null;
          else merged = withMine(raw, pending.review);
        } else if (pending) {
          pendingMineRef.current = null;
        }
        const deleted = deletedMineRef.current;
        if (deleted && Date.now() - deleted.at < PENDING_MERGE_MS) {
          if (!serverMine && !raw.reviews.some((r) => r.id === deleted.id)) {
            deletedMineRef.current = null;
          } else {
            merged = withoutMine(merged, deleted.id);
          }
        } else if (deleted) {
          deletedMineRef.current = null;
        }
        setStats(merged);
        return { stats: merged, mineConfirmed, mineAbsent: !serverMine };
      } catch {
        setStatsError(true);
        return { stats: null, mineConfirmed: false, mineAbsent: false };
      }
    },
    [app.id, user?.uid, withMine, withoutMine],
  );

  useEffect(() => {
    pendingMineRef.current = null;
    deletedMineRef.current = null;
    setStats(null);
    void reload();
  }, [reload]);

  async function share() {
    try {
      await Share.share({
        message: `${app.name} na i3-Store, a loja oficial dos aplicativos do Gabriel: ${STORE_BASE}/`,
        title: app.name,
      });
    } catch {}
  }

  const chips = Array.from(
    new Set([app.category, meta.chip, 'Grátis'].filter(Boolean) as string[]),
  );
  const noteBlocks = parseReleaseNotes(app.releaseNotes);
  // Segurança dos dados fechado mostra SÓ título e seta (pedido do
  // Gabriel): a descrição inteira só aparece com o card aberto.

  const infoRows: [string, string][] = [
    ['Versão', app.version ?? '—'],
    ['Atualizado em', fmtDate(app.releasedAt)],
    ['Tamanho', fmtMB(app.sizeBytes)],
    ['Downloads', stats ? String(stats.downloads) : '—'],
    ['Oferecido por', 'Gabriel'],
    ['Categoria', app.category],
    ['Login', app.soon ? '—' : 'Google (Firebase)'],
    ['Preço', 'Grátis'],
  ];

  /** Estado real de uma recomendação (nunca inventado). */
  function recState(a: CatalogApp): { label: string; tone: 'on' | 'soon' | 'plain' } {
    if (a.soon) return { label: 'EM BREVE', tone: 'soon' };
    const info = installedOf(a);
    const act = actionFor(a, info);
    if (act === 'update') return { label: 'Atualização disponível', tone: 'on' };
    if (info?.installed) {
      return {
        label: `Instalado${info.versionName ? ` · versão ${info.versionName}` : ''}`,
        tone: 'on',
      };
    }
    if (!a.available || !a.version) return { label: 'Indisponível no momento', tone: 'plain' };
    return { label: `Versão ${a.version} · Grátis`, tone: 'plain' };
  }

  return (
    <Animated.View
      style={[
        styles.root,
        {
          opacity: enter,
          transform: [{
            translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [36, 0] }),
          }],
        },
      ]}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Só voltar no topo — sem seta de compartilhar aqui. */}
        <View style={styles.topRow}>
          <BackButton onPress={onBack} />
        </View>

        <View style={styles.head}>
          <AppIcon app={app} size={88} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{app.name}</Text>
            <Text style={styles.dev}>Gabriel</Text>
            <Text style={styles.sub}>
              {app.category} · Grátis{app.soon ? ' · Em breve' : app.beta ? ' · BETA' : ''}
            </Text>
          </View>
        </View>

        {/* Estatísticas reais do servidor/catálogo */}
        <View style={styles.statsRow}>
          <View style={styles.stat}>
            {stats && stats.ratingCount > 0 ? (
              <>
                <Text style={styles.statValue}>
                  {stats.ratingAvg.toFixed(1).replace('.', ',')} ★
                </Text>
                <Text style={styles.statLabel}>
                  {stats.ratingCount} avaliaç{stats.ratingCount === 1 ? 'ão' : 'ões'}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.statValue}>— ★</Text>
                <Text style={styles.statLabel}>{stats ? 'Sem avaliações' : 'Carregando…'}</Text>
              </>
            )}
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <View style={styles.classBadge}><Text style={styles.classTxt}>L</Text></View>
            <Text style={styles.statLabel}>Classificação Livre</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <Text style={styles.statValue}>↓ {stats ? stats.downloads : '—'}</Text>
            <Text style={styles.statLabel}>downloads</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <Text style={styles.statValue}>{app.version ?? '—'}</Text>
            <Text style={styles.statLabel}>versão</Text>
          </View>
        </View>
        {statsError ? (
          <Pressable onPress={() => void reload()} hitSlop={8}>
            <Text style={styles.warn}>
              Não consegui carregar as estatísticas agora (sem conexão?). Toque para tentar de novo.
            </Text>
          </Pressable>
        ) : null}

        <View style={styles.buttonsRow}>
          <View style={{ flex: 1 }}>
            <PressScale style={styles.shareBtn} onPress={() => void share()}>
              <Text style={styles.shareTxt}>Compartilhar</Text>
            </PressScale>
          </View>
          <ActionButton
            action={action}
            label={ACTION_TITLE[action]}
            flex
            onPress={() => onAction(app)}
          />
        </View>
        <Text style={styles.installedLine}>
          {app.soon
            ? 'Este aplicativo ainda está em preparação.'
            : !app.available
              ? 'Versão ainda não publicada ou catálogo desatualizado.'
              : installed?.installed
                ? action === 'update'
                  ? `Instalado · versão ${installed.versionName ?? '—'} — nova versão ${app.version} disponível`
                  : `Instalado neste celular · versão ${installed.versionName ?? '—'}`
                : `Não instalado · ${fmtMB(app.sizeBytes)} para baixar`}
        </Text>

        {!app.soon ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Avaliação do app</Text>
            <Text style={styles.sectionSub}>Dê sua opinião — toque nas estrelas</Text>
            <View style={{ marginTop: 14 }}>
              <Stars
                value={draftStars ?? mine?.stars ?? 0}
                size={36}
                spread
                onPick={pickStars}
              />
            </View>
            <Pressable
              onPress={() => setFormRequest({ stars: null, nonce: Date.now() })}
              hitSlop={8}
              style={{ marginTop: 16 }}
            >
              <Text style={styles.reviewLink}>
                {mine ? 'Editar sua resenha' : 'Escreva uma resenha'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Suporte para apps: desenvolvedor, e-mail e o card do GitHub
            aqui dentro — fechou o Suporte, o card fecha junto (saiu da
            parte dos comentários). */}
        <Expandable title="Suporte para apps">
          <Text style={styles.body}>
            Desenvolvedor: <Text style={styles.bodyStrong}>Gabriel Silva</Text>
          </Text>
          <Pressable
            onPress={() =>
              void Linking.openURL('mailto:i3iell26@gmail.com').catch(() => {})
            }
            hitSlop={6}
            accessibilityRole="link"
            accessibilityLabel="E-mail para contato: i3iell26@gmail.com"
            style={{ marginTop: 10 }}
          >
            <Text style={styles.body}>E-mail para contato:</Text>
            <Text style={styles.reviewLink}>i3iell26@gmail.com</Text>
          </Pressable>
          <PressScale
            style={styles.githubCard}
            onPress={() => void Linking.openURL('https://github.com/i3ieel').catch(() => {})}
            accessibilityLabel="Gabriel no GitHub — github.com/i3ieel"
            accessibilityRole="link"
          >
            <View style={styles.githubBadge}>
              <Text style={styles.githubBadgeTxt}>GH</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.githubName}>Gabriel no GitHub</Text>
              <Text style={styles.githubLink}>github.com/i3ieel</Text>
            </View>
            <CircleArrow />
          </PressScale>
        </Expandable>

        <View style={[styles.section, { borderBottomWidth: 0, paddingBottom: 2 }]}>
          <PressScale
            style={styles.sectionHead}
            onPress={openDetails}
            accessibilityLabel="Sobre este app — ver detalhes"
          >
            <Text style={styles.sectionTitle}>Sobre este app</Text>
            <CircleArrow />
          </PressScale>
          {meta.tagline ? <Text style={styles.tagline}>{meta.tagline}</Text> : null}
          <View style={styles.chips}>
            {chips.map((chip) => (
              <PressScale
                key={chip}
                style={styles.chip}
                onPress={() => onSearchChip?.(chip)}
                accessibilityLabel={`Buscar ${chip}`}
              >
                <Text style={styles.chipTxt}>{chip}</Text>
              </PressScale>
            ))}
          </View>
        </View>

        {meta.media.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            nestedScrollEnabled
            directionalLockEnabled
            disableIntervalMomentum
            keyboardShouldPersistTaps="handled"
            style={styles.carousel}
            contentContainerStyle={styles.carouselContent}
            snapToOffsets={meta.media.map((_, i) =>
              meta.media
                .slice(0, i)
                .reduce(
                  (acc, m) =>
                    acc +
                    (m.aspect && m.aspect > 1.2
                      ? Math.round(190 * Math.min(m.aspect, 1.9))
                      : SHOT_W) +
                    SHOT_GAP,
                  0,
                ),
            )}
            decelerationRate="fast"
          >
            {meta.media.map((item, i) => (
              <ShotThumb
                key={i}
                item={item}
                index={i}
                total={meta.media.length}
                onOpen={openGallery}
              />
            ))}
          </ScrollView>
        ) : null}

        {!app.soon ? (
          <View style={styles.section}>
            <Reviews
              key={app.id}
              app={app}
              stats={stats}
              user={user}
              onRequireLogin={onRequireLogin}
              reload={reload}
              onConfirmedReview={applyConfirmedReview}
              onDeletedReview={applyDeletedReview}
              formRequest={formRequest}
              onFormClose={() => setDraftStars(null)}
              registerBack={(fn) => { reviewsBackRef.current = fn; }}
            />
          </View>
        ) : null}

        <Expandable title="Segurança dos dados">
          <Text style={styles.body}>{meta.safety}</Text>
        </Expandable>

        {/* Recomendações em carrossel: cada outro aplicativo em seu
            card estilo loja, deslizando para o lado e mostrando a
            bordinha do próximo. Cresce sozinha com o catálogo, sem a
            própria i3-Store; "Em breve" identificado e sem ABRIR. */}
        {others.length > 0 ? (
          <View style={[styles.section, { borderBottomWidth: 0 }]}>
            <Text style={styles.sectionTitle}>Você também pode gostar</Text>
            <Text style={styles.sectionSub}>
              Outros aplicativos da loja. A lista cresce sozinha conforme
              entram aplicativos novos.
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              nestedScrollEnabled
              directionalLockEnabled
              disableIntervalMomentum
              decelerationRate="fast"
              keyboardShouldPersistTaps="handled"
              style={styles.recCarousel}
              contentContainerStyle={styles.recCarouselContent}
              snapToOffsets={others.map((_, i) => i * (REC_W + REC_GAP))}
              onMomentumScrollEnd={(e) => {
                const i = Math.round(
                  e.nativeEvent.contentOffset.x / (REC_W + REC_GAP),
                );
                setRecIndex(Math.max(0, Math.min(others.length - 1, i)));
              }}
            >
              {others.map((a) => {
                const st = recState(a);
                const tagline = metaOf(a).tagline;
                const card = (
                  <>
                    <View style={styles.recHead}>
                      <AppIcon app={a} size={56} />
                      <View
                        style={[
                          styles.recBadge,
                          st.tone === 'on' && styles.recBadgeOn,
                        ]}
                      >
                        <Text
                          style={[
                            styles.recBadgeTxt,
                            st.tone === 'on' && { color: C.dgreen },
                          ]}
                          numberOfLines={2}
                        >
                          {st.label}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.recName} numberOfLines={2}>{a.name}</Text>
                    <Text style={styles.recSub} numberOfLines={1}>{a.category}</Text>
                    {tagline ? (
                      <Text style={styles.recTagline} numberOfLines={2}>
                        {tagline}
                      </Text>
                    ) : null}
                    <View style={{ flex: 1 }} />
                    {!a.soon ? (
                      <View style={styles.recAction}>
                        <ActionButton
                          action={actionFor(a, installedOf(a))}
                          small
                          onPress={() => onAction(a)}
                        />
                      </View>
                    ) : null}
                  </>
                );
                return a.soon || !onOpenApp ? (
                  <View
                    key={a.id}
                    style={[styles.recCard, { width: REC_W }]}
                    accessibilityLabel={`${a.name} — ${st.label}`}
                  >
                    {card}
                  </View>
                ) : (
                  <PressScale
                    key={a.id}
                    style={[styles.recCard, { width: REC_W }]}
                    onPress={() => onOpenApp(a)}
                    accessibilityLabel={`${a.name} — ${st.label}`}
                  >
                    {card}
                  </PressScale>
                );
              })}
            </ScrollView>
            {others.length > 1 ? (
              <View style={styles.recDots}>
                {others.map((a, i) => (
                  <View
                    key={a.id}
                    style={[
                      styles.recDot,
                      i === recIndex && styles.recDotOn,
                    ]}
                  />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <Gallery items={meta.media} index={gallery} onClose={() => setGallery(null)} />

      {/* Detalhes, deslizando por cima da página (novidades ficam aqui) */}
      {detailsOpen ? (
        <Animated.View
          style={[styles.detailsRoot, { transform: [{ translateX: detailsX }] }]}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.detailsHead}>
              <BackButton onPress={closeDetails} />
              <AppIcon app={app} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.detailsName}>{app.name}</Text>
                <Text style={styles.sub}>Detalhes</Text>
              </View>
            </View>
            <View style={styles.detailsDivider} />

            <Text style={styles.detailsTitle}>Sobre este app</Text>
            {meta.tagline ? <Text style={styles.tagline}>{meta.tagline}</Text> : null}
            {meta.about ? (
              <Text style={[styles.body, { marginTop: 8 }]}>{meta.about}</Text>
            ) : null}

            <Text style={[styles.detailsTitle, { marginTop: 30 }]}>
              Novidades{app.version ? ` da versão ${app.version}` : ''}
            </Text>
            {noteBlocks.length > 0 ? (
              noteBlocks.map((b, i) =>
                b.type === 'heading' ? (
                  <Text key={i} style={styles.noteHeading}>{b.text}</Text>
                ) : b.type === 'bullet' ? (
                  <View key={i} style={styles.noteBulletRow}>
                    <View style={styles.noteDot} />
                    <Text style={[styles.body, { flex: 1 }]}>{b.text}</Text>
                  </View>
                ) : (
                  <Text key={i} style={[styles.body, { marginTop: 8 }]}>{b.text}</Text>
                ),
              )
            ) : (
              <Text style={styles.body}>
                {app.version
                  ? 'Sem notas de lançamento registradas para esta versão.'
                  : app.soon
                    ? 'Quando o aplicativo sair, as novidades de cada versão aparecem aqui.'
                    : 'As novidades vêm da versão publicada no GitHub e aparecem assim que o catálogo atualizar.'}
              </Text>
            )}

            <Text style={[styles.detailsTitle, { marginTop: 30 }]}>Dados do app</Text>
            {infoRows.map(([k, v]) => (
              <View key={k} style={styles.infoRow}>
                <Text style={styles.infoKey}>{k}</Text>
                <Text style={styles.infoValue}>{v}</Text>
              </View>
            ))}
          </ScrollView>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const makeStyles = (C: Palette, isDark: boolean) => StyleSheet.create({
  root: { flex: 1, backgroundColor: C.cream },
  content: { paddingHorizontal: 20, paddingTop: 48, paddingBottom: 48 },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  head: { flexDirection: 'row', gap: 18, marginTop: 16, alignItems: 'center' },
  name: { color: C.ink, fontSize: 28, fontWeight: '800' },
  dev: { color: C.green, fontWeight: '600', fontSize: 16, marginTop: 4 },
  sub: { color: C.mut, fontSize: 14.5, marginTop: 2 },
  statsRow: {
    flexDirection: 'row', alignItems: 'center', marginTop: 24, paddingVertical: 6,
  },
  stat: { flex: 1, alignItems: 'center', gap: 4 },
  statDivider: { width: 1, height: 42, backgroundColor: C.lineL },
  statValue: { color: C.ink, fontSize: 17, fontWeight: '700' },
  statLabel: { color: C.mut, fontSize: 11.5, textAlign: 'center' },
  classBadge: {
    backgroundColor: C.green, borderRadius: 6, width: 28, height: 28,
    alignItems: 'center', justifyContent: 'center',
  },
  classTxt: { color: C.onAccent, fontWeight: '800', fontSize: 16 },
  warn: { color: isDark ? C.gold : '#8a5a00', fontSize: 13.5, marginTop: 12, lineHeight: 18 },
  buttonsRow: { flexDirection: 'row', gap: 12, marginTop: 20 },
  shareBtn: {
    height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: C.lineL,
    backgroundColor: C.white, alignItems: 'center', justifyContent: 'center',
  },
  shareTxt: { color: C.green, fontWeight: '700', fontSize: 15.5 },
  installedLine: { color: C.mut, fontSize: 14, textAlign: 'center', marginTop: 12 },
  section: { paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: C.lineL },
  sectionHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
  },
  sectionTitle: { fontSize: 21, fontWeight: '700', color: C.ink },
  sectionSub: { color: C.mut, fontSize: 15, marginTop: 3, lineHeight: 21 },
  reviewLink: { color: C.green, fontWeight: '700', fontSize: 15.5 },
  tagline: { color: C.ink, fontSize: 16.5, lineHeight: 23, marginTop: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  chip: {
    borderWidth: 1, borderColor: C.lineL, borderRadius: 20,
    paddingHorizontal: 18, paddingVertical: 9, backgroundColor: C.white,
  },
  chipTxt: { fontSize: 14.5, fontWeight: '600', color: C.ink },
  carousel: { marginHorizontal: -20 },
  carouselContent: { gap: SHOT_GAP, paddingHorizontal: 20, paddingVertical: 18, alignItems: 'center' },
  shot: {
    width: SHOT_W, height: 300, borderRadius: 16, backgroundColor: C.white,
    borderWidth: 1, borderColor: C.lineL,
  },
  shotPlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center', justifyContent: 'center',
  },
  shotPlayCircle: {
    width: 54, height: 54, borderRadius: 27,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center', justifyContent: 'center',
  },
  shotPlayGlyph: { color: '#fff', fontSize: 22, marginLeft: 3 },
  shotVideoTag: {
    position: 'absolute', left: 10, bottom: 10,
    backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  shotVideoTagTxt: {
    color: '#fff', fontSize: 11, fontWeight: '800', letterSpacing: 0.4,
  },
  body: { color: C.ink, fontSize: 15.5, lineHeight: 22 },
  bodyStrong: { color: C.ink, fontWeight: '700' },
  githubCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16,
    backgroundColor: C.white, borderWidth: 1, borderColor: C.lineL,
    borderRadius: 22, paddingHorizontal: 16, paddingVertical: 14,
  },
  githubBadge: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: C.ink,
    alignItems: 'center', justifyContent: 'center',
  },
  githubBadgeTxt: { color: C.cream, fontWeight: '800', fontSize: 17 },
  githubName: { color: C.ink, fontWeight: '700', fontSize: 16.5 },
  githubLink: { color: C.green, fontWeight: '600', fontSize: 14.5, marginTop: 2 },
  recCarousel: { marginHorizontal: -20, marginTop: 16 },
  recCarouselContent: {
    gap: REC_GAP, paddingHorizontal: 20, paddingVertical: 4,
    alignItems: 'stretch',
  },
  recCard: {
    backgroundColor: C.white, borderWidth: 1, borderColor: C.lineL,
    borderRadius: 24, padding: 16, minHeight: 212, flex: 1,
  },
  recHead: {
    flexDirection: 'row', alignItems: 'flex-start',
    justifyContent: 'space-between', gap: 8, marginBottom: 12,
  },
  recName: { color: C.ink, fontSize: 18, fontWeight: '700', lineHeight: 23 },
  recSub: { color: C.mut, fontSize: 14.5, marginTop: 2 },
  recTagline: { color: C.mut, fontSize: 13.5, lineHeight: 18, marginTop: 8 },
  recBadge: {
    flexShrink: 1, backgroundColor: C.softCircle, borderRadius: 12,
    paddingHorizontal: 10, paddingVertical: 4, marginTop: 2,
  },
  recBadgeOn: { backgroundColor: C.greenSoft },
  recBadgeTxt: { color: C.mut, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.3 },
  recAction: { alignSelf: 'flex-start', marginTop: 14 },
  recDots: {
    flexDirection: 'row', justifyContent: 'center', gap: 7, marginTop: 14,
  },
  recDot: {
    width: 8, height: 8, borderRadius: 4, backgroundColor: C.lineL,
  },
  recDotOn: { width: 22, backgroundColor: C.green },
  detailsRoot: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: C.cream, elevation: 8,
  },
  detailsHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  detailsName: { color: C.ink, fontSize: 19, fontWeight: '700' },
  detailsDivider: { height: 1, backgroundColor: C.lineL, marginTop: 16 },
  detailsTitle: { fontSize: 21, fontWeight: '700', color: C.ink, marginTop: 22, marginBottom: 6 },
  noteHeading: { fontSize: 16.5, fontWeight: '700', color: C.ink, marginTop: 16, marginBottom: 4 },
  noteBulletRow: { flexDirection: 'row', gap: 12, marginTop: 10, paddingRight: 4 },
  noteDot: {
    width: 8, height: 8, borderRadius: 4, backgroundColor: C.green, marginTop: 8,
  },
  infoRow: {
    flexDirection: 'row', justifyContent: 'space-between', gap: 16,
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.lineL,
  },
  infoKey: { color: C.mut, fontSize: 15 },
  infoValue: { color: C.ink, fontSize: 15, fontWeight: '600', textAlign: 'right', flexShrink: 1 },
});
