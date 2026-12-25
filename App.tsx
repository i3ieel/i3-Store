// i3-Store — loja oficial dos aplicativos do Gabriel.
// Home clara compacta e página do aplicativo clara (prévia v2 aprovada),
// download dentro da loja com progresso real e instalação confirmada pelo
// Android. Versões vêm do /api/catalog (releases do GitHub), nunca fixas.
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, AppState, BackHandler, Easing, Pressable,
  RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { loadCatalog } from './src/api';
import {
  ActionButton, AnimatedCollapse, AppIcon, Avatar, CircleArrow, Logo,
  PressScale, Sheet,
} from './src/components';
import { DetailScreen } from './src/DetailScreen';
import {
  cancelDownload, clearDownload, installDownload, openInstallPermission,
  startDownload, useDownloads,
} from './src/downloads';
import { DownloadSheet } from './src/DownloadSheet';
import {
  friendlyAuthError, signInWithGoogle, signOutAll, watchAuth, type CloudUser,
} from './src/firebase';
import { actionFor, nativeAvailable, openInstalledApp, refreshInstalled } from './src/installed';
import { metaOf } from './src/meta';
import { notifyUpdates } from './src/notifications';
import { isReducedMotion } from './src/components';
import { C } from './src/theme';
import { fmtMB, parseReleaseNotes } from './src/utils';
import {
  BUNDLED_NOTES, CURRENT_VERSION, markWhatsNewSeen, shouldShowWhatsNew,
} from './src/whatsnew';
import type { Catalog, CatalogApp, InstalledInfo } from './src/types';
import { cmpVersion, fmtDate, norm } from './src/utils';

type Tab = 'home' | 'search' | 'account';

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [installed, setInstalled] = useState<Record<string, InstalledInfo>>({});
  const [user, setUser] = useState<CloudUser | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [pendingDownload, setPendingDownload] = useState<CatalogApp | null>(null);
  const [downloadApp, setDownloadApp] = useState<CatalogApp | null>(null);
  const [accountAppsOpen, setAccountAppsOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [pendingHome, setPendingHome] = useState(false);
  const downloads = useDownloads();
  // Voltar interno da página do aplicativo (Detalhes) tem prioridade.
  const detailBackRef = useRef<(() => boolean) | null>(null);
  const catalogRef = useRef<Catalog | null>(null);
  catalogRef.current = catalog;

  const apps = catalog?.apps ?? [];
  const selected = apps.find((a) => a.id === selectedId) ?? null;

  const refreshAll = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    const { catalog: cat, offline: off } = await loadCatalog();
    setCatalog(cat);
    setOffline(off);
    const inst = await refreshInstalled(cat.apps);
    setInstalled(inst);
    setLoading(false);
    setRefreshing(false);
    void notifyUpdates(cat.apps, inst);
  }, []);

  useEffect(() => {
    void refreshAll();
    const unsub = watchAuth(setUser);
    // "O que mudou": uma vez ao abrir a versão nova instalada.
    void shouldShowWhatsNew().then(setWhatsNewOpen);
    return unsub;
  }, [refreshAll]);

  // Ao voltar ao app: relê catálogo/instalados (ex.: depois de instalar).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refreshAll();
    });
    return () => sub.remove();
  }, [refreshAll]);

  // Toque na notificação de versão nova abre a página do aplicativo.
  useEffect(() => {
    const open = (data: any) => {
      const id = data?.appId;
      if (typeof id === 'string') setSelectedId(id);
    };
    const sub = Notifications.addNotificationResponseReceivedListener((r) =>
      open(r.notification.request.content.data),
    );
    Notifications.getLastNotificationResponseAsync()
      .then((r) => r && open(r.notification.request.content.data))
      .catch(() => {});
    return () => sub.remove();
  }, []);

  // Voltar do Android fecha só a camada de cima (folhas/galeria são Modals
  // com onRequestClose próprio; aqui tratamos página do app e abas).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (downloadApp) { setDownloadApp(null); return true; }
      if (loginOpen) { setLoginOpen(false); return true; }
      if (detailBackRef.current?.()) return true;
      if (selectedId) { setSelectedId(null); return true; }
      if (tab !== 'home') { setTab('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [downloadApp, loginOpen, selectedId, tab]);

  // Instalou (pela home ou pela página): o card/estado de download some.
  useEffect(() => {
    for (const app of apps) {
      const info = installed[app.id];
      if (
        info?.installed && info.versionName && app.version &&
        cmpVersion(info.versionName, app.version) >= 0 &&
        downloads[app.id]
      ) {
        clearDownload(app.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apps, installed]);

  const doLogin = useCallback(async () => {
    setLoginBusy(true);
    try {
      await signInWithGoogle();
      setLoginOpen(false);
      if (pendingDownload) {
        if (pendingHome) void startDownload(pendingDownload);
        else setDownloadApp(pendingDownload);
        setPendingDownload(null);
        setPendingHome(false);
      }
    } catch (e) {
      Alert.alert('Entrar', friendlyAuthError(e));
    } finally {
      setLoginBusy(false);
    }
  }, [pendingDownload, pendingHome]);

  const requireLogin = useCallback((after?: CatalogApp) => {
    if (after) setPendingDownload(after);
    setLoginOpen(true);
  }, []);

  const onAction = useCallback(
    async (app: CatalogApp) => {
      const action = actionFor(app, installed[app.id]);
      if (action === 'soon' || action === 'unavailable') return;
      if (action === 'open') {
        const ok = await openInstalledApp(app.packageName);
        if (!ok) {
          Alert.alert(
            app.name,
            nativeAvailable
              ? 'Não consegui abrir o aplicativo. Ele pode ter sido desinstalado — puxe a tela para atualizar.'
              : 'A detecção de aplicativos instalados só funciona na versão instalada da i3-Store.',
          );
          void refreshAll();
        }
        return;
      }
      // OBTER / ATUALIZAR: download exige login (1 contado por conta).
      if (!user) return requireLogin(app);
      setDownloadApp(app);
    },
    [installed, user, requireLogin, refreshAll],
  );

  const confirmSignOut = useCallback(() => {
    Alert.alert('Sair da conta?', 'Você continua podendo navegar, mas baixar e avaliar pede login de novo.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair', style: 'destructive',
        onPress: () => void signOutAll().catch(() => {}),
      },
    ]);
  }, []);

  const featured = apps.find((a) => a.featured && !a.soon) ?? apps.find((a) => !a.soon);
  const soon = apps.filter((a) => a.soon);
  const mine = apps.filter((a) => !a.soon);
  const results = useMemo(() => {
    const q = norm(query);
    if (!q) return apps;
    return apps.filter((a) => {
      const meta = metaOf(a.id);
      return (
        norm(a.name).includes(q) ||
        norm(a.category).includes(q) ||
        norm(meta.chip ?? '').includes(q) ||
        norm(meta.tagline).includes(q) ||
        (q === 'gratis' && !a.soon)
      );
    });
  }, [apps, query]);

  const staleNote =
    offline || catalog?.source === 'stale' || catalog?.source === 'fallback'
      ? 'Catálogo desatualizado ou sem internet: mostrando a última versão conhecida. Puxe para atualizar.'
      : catalog?.source === 'cache'
        ? `Catálogo de ${fmtDate(catalog.generatedAt)} (cache do servidor).`
        : null;



  /* ----- Card de nova versão na tela inicial (estilo Minha Escala) ----- */
  const updates = apps.filter((a) => actionFor(a, installed[a.id]) === 'update');

  function FadeSlide({ children }: { children: React.ReactNode }) {
    const anim = useState(() => new Animated.Value(0))[0];
    useEffect(() => {
      Animated.timing(anim, {
        toValue: 1,
        duration: isReducedMotion() ? 0 : 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }, [anim]);
    return (
      <Animated.View
        style={{
          opacity: anim,
          transform: [{
            translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }),
          }],
        }}
      >
        {children}
      </Animated.View>
    );
  }

  function updateCard(app: CatalogApp) {
    const info = installed[app.id];
    const dl = downloads[app.id];
    const stage = dl?.stage;
    const pct =
      dl?.total && dl.total > 0
        ? Math.min(100, Math.floor((dl.written / dl.total) * 100))
        : null;
    const isStore = app.id === 'i3-store';
    return (
      <FadeSlide key={`upd-${app.id}`}>
        <View style={styles.updateCard}>
          <View style={styles.updateTag}>
            <View style={styles.goldDot} />
            <Text style={styles.updateTagTxt}>NOVA VERSÃO</Text>
          </View>
          <Pressable
            style={styles.updateHead}
            onPress={() => setSelectedId(app.id)}
            accessibilityLabel={`Ver ${app.name}`}
          >
            <AppIcon app={app} size={64} />
            <View style={{ flex: 1 }}>
              <Text style={styles.updateName}>{app.name}</Text>
              <Text style={styles.rowSub}>
                Nova versão {app.version} disponível
                {info?.versionName ? ` · instalada ${info.versionName}` : ''}
              </Text>
              <Text style={styles.rowSub}>
                {app.sizeBytes ? fmtMB(app.sizeBytes) : ''}
                {app.sizeBytes && app.releasedAt ? ' · ' : ''}
                {app.releasedAt ? fmtDate(app.releasedAt) : ''}
              </Text>
            </View>
          </Pressable>

          {stage === 'downloading' || stage === 'ready' || stage === 'installing' ? (
            <>
              <View style={styles.progressRow}>
                <Text style={styles.progressLabel}>
                  {stage === 'downloading'
                    ? `Baixando… ${fmtMB(dl?.written)} de ${fmtMB(dl?.total)}`
                    : 'Download concluído, pronto para instalar'}
                </Text>
                <Text style={styles.progressPct}>{pct !== null ? `${pct}%` : '…'}</Text>
              </View>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${pct ?? 0}%` }]} />
              </View>
            </>
          ) : null}
          {dl?.error ? <Text style={styles.updateError}>{dl.error}</Text> : null}
          {stage === 'cancelled' ? (
            <Text style={styles.rowSub}>Download cancelado. Nada foi instalado.</Text>
          ) : null}
          {stage === 'ready' && isStore ? (
            <Text style={styles.rowSub}>
              Ao instalar, o Android fecha a i3-Store para atualizar. Depois é só abrir a
              nova versão — sua conta e seus dados ficam.
            </Text>
          ) : null}

          <View style={styles.updateActions}>
            {stage === 'downloading' ? (
              <PressScale
                style={[styles.btnOutline, { flex: 1 }]}
                onPress={() => void cancelDownload(app.id)}
              >
                <Text style={styles.btnOutlineTxt}>Cancelar</Text>
              </PressScale>
            ) : stage === 'ready' || stage === 'installing' ? (
              <PressScale
                style={[styles.btnMain, { flex: 1 }, stage === 'installing' && styles.btnDisabled]}
                onPress={() =>
                  void installDownload(app).then((ok) => { if (ok) void refreshAll(); })
                }
                disabled={stage === 'installing'}
              >
                {stage === 'installing' ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnMainTxt}>Instalar</Text>
                )}
              </PressScale>
            ) : (
              <PressScale
                style={[styles.btnMain, { flex: 1 }]}
                onPress={() => {
                  if (!user) {
                    setPendingDownload(app);
                    setPendingHome(true);
                    setLoginOpen(true);
                    return;
                  }
                  void startDownload(app);
                }}
              >
                <Text style={styles.btnMainTxt}>
                  {stage === 'error' || stage === 'cancelled'
                    ? 'Baixar de novo'
                    : 'Baixar atualização'}
                </Text>
              </PressScale>
            )}
          </View>
          {dl?.error && stage === 'ready' ? (
            <Pressable onPress={() => void openInstallPermission()} style={{ marginTop: 12 }}>
              <Text style={styles.updateLink}>Permitir a i3-Store instalar aplicativos</Text>
            </Pressable>
          ) : null}
        </View>
      </FadeSlide>
    );
  }

  /* ----- Card "O que mudou" da nova versão da i3-Store ----- */
  function whatsNewCard() {
    const store = apps.find((a) => a.id === 'i3-store');
    const notes =
      store?.version === CURRENT_VERSION && store.releaseNotes
        ? store.releaseNotes
        : BUNDLED_NOTES;
    const blocks = parseReleaseNotes(notes);
    if (!blocks.length) return null;
    return (
      <FadeSlide>
        <View style={styles.whatsCard}>
          <View style={styles.updateTag}>
            <View style={styles.goldDot} />
            <Text style={styles.updateTagTxt}>O QUE MUDOU</Text>
          </View>
          <Text style={styles.updateName}>i3-Store {CURRENT_VERSION}</Text>
          {blocks.map((b, i) =>
            b.type === 'heading' ? (
              <Text key={i} style={styles.whatsHeading}>{b.text}</Text>
            ) : (
              <View key={i} style={styles.whatsRow}>
                <View style={styles.whatsDot} />
                <Text style={styles.whatsTxt}>{b.text}</Text>
              </View>
            ),
          )}
          <PressScale
            style={[styles.btnMain, { marginTop: 16 }]}
            onPress={() => {
              setWhatsNewOpen(false);
              void markWhatsNewSeen();
            }}
          >
            <Text style={styles.btnMainTxt}>Entendi</Text>
          </PressScale>
        </View>
      </FadeSlide>
    );
  }

  function renderSheets() {
    return (
      <>
        <Sheet visible={loginOpen} onClose={() => setLoginOpen(false)} title="Entre para baixar">
          <View style={{ alignItems: 'center', paddingVertical: 6 }}>
            <Logo size={72} />
            <Text style={styles.loginTitle}>Entre com sua conta Google</Text>
            <Text style={styles.loginTxt}>
              É a mesma conta da loja no site. O download é contado uma vez por conta e suas
              avaliações ficam ligadas ao seu perfil.
            </Text>
          </View>
          <Pressable
            style={[styles.googleBtn, loginBusy && { opacity: 0.6 }]}
            onPress={() => void doLogin()}
          >
            {loginBusy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.googleBtnTxt}>Continuar com Google</Text>
            )}
          </Pressable>
          <Pressable onPress={() => setLoginOpen(false)} style={{ marginTop: 14 }}>
            <Text style={styles.cancelTxt}>Agora não</Text>
          </Pressable>
        </Sheet>
        <DownloadSheet
          app={downloadApp}
          onClose={() => setDownloadApp(null)}
          onDone={() => void refreshAll()}
        />
      </>
    );
  }

  function appRow(app: CatalogApp) {
    const info = installed[app.id];
    const action = actionFor(app, info);
    return (
      <PressScale key={app.id} style={styles.card} onPress={() => setSelectedId(app.id)}>
        <AppIcon app={app} size={60} />
        <View style={{ flex: 1 }}>
          <Text style={styles.rowName}>{app.name}</Text>
          <Text style={styles.rowSub}>
            {app.soon
              ? `${app.category} · Futuro aplicativo`
              : info?.installed
                ? action === 'update'
                  ? `Instalado · ${info.versionName ?? '—'} → ${app.version} disponível`
                  : `Instalado · versão ${info.versionName ?? '—'}`
                : app.available
                  ? `${app.category} · versão ${app.version}`
                  : `${app.category} · versão ainda não publicada`}
          </Text>
        </View>
        <ActionButton action={action} small onPress={() => void onAction(app)} />
      </PressScale>
    );
  }

  const installedMine = mine.filter((a) => installed[a.id]?.installed);

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refreshAll(true)} tintColor={C.green} />
        }
      >
        {tab === 'home' && (
          <>
            <View style={styles.header}>
              <Logo size={54} />
              <View style={{ flex: 1 }}>
                <Text style={styles.storeName}>i3-Store</Text>
                <Text style={styles.storeSub}>Loja oficial dos seus aplicativos</Text>
              </View>
              {/* Toque no perfil abre a Conta — nunca desconecta direto. */}
              <Pressable onPress={() => setTab('account')} accessibilityLabel="Minha conta">
                <Avatar name={user?.displayName || 'G'} photo={user?.photoURL || undefined} size={46} />
              </Pressable>
            </View>

            <Pressable style={styles.searchBar} onPress={() => setTab('search')}>
              <Text style={styles.searchIcon}>⌕</Text>
              <Text style={styles.searchHint}>Buscar aplicativos</Text>
            </Pressable>

            {staleNote ? <Text style={styles.stale}>{staleNote}</Text> : null}
            {loading ? <ActivityIndicator color={C.green} style={{ marginTop: 30 }} /> : null}

            {whatsNewOpen ? whatsNewCard() : null}
            {updates.map((a) => updateCard(a))}

            {featured ? (
              <View style={styles.featured}>
                <View style={styles.featuredTag}>
                  <View style={styles.goldDot} />
                  <Text style={styles.featuredTagTxt}>DESTAQUE</Text>
                </View>
                <Pressable style={styles.featuredHead} onPress={() => setSelectedId(featured.id)}>
                  <AppIcon app={featured} size={84} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.featuredName}>{featured.name}</Text>
                    <Text style={styles.rowSub}>{metaOf(featured.id).tagline}</Text>
                  </View>
                </Pressable>
                <View style={styles.featuredFoot}>
                  <View style={styles.installedPill}>
                    <Text style={styles.installedPillTxt}>
                      {installed[featured.id]?.installed
                        ? actionFor(featured, installed[featured.id]) === 'update'
                          ? 'Atualização disponível'
                          : 'Instalado'
                        : 'Grátis'}
                    </Text>
                  </View>
                  <ActionButton
                    action={actionFor(featured, installed[featured.id])}
                    onPress={() => void onAction(featured)}
                  />
                </View>
              </View>
            ) : null}

            {soon.length > 0 && (
              <>
                <Text style={styles.soonTitle}>Em breve</Text>
                <View style={styles.soonRow}>
                  {soon.map((a) => (
                    <View key={a.id} style={styles.soonCard}>
                      <View style={styles.soonHead}>
                        <AppIcon app={a} size={44} />
                        <View style={styles.soonBadge}>
                          <Text style={styles.soonBadgeTxt}>EM BREVE</Text>
                        </View>
                      </View>
                      <Text style={styles.soonName}>{a.name}</Text>
                      <Text style={styles.soonCat}>{a.category}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            {updates.length === 0 ? (
            <View style={styles.noticeCard}>
              <Text style={styles.noticeTitle}>Avisos de versão nova</Text>
              <Text style={styles.noticeTxt}>
                Quando um aplicativo instalado tiver versão nova, a i3-Store avisa por notificação
                e mostra o card de atualização aqui na tela inicial.
              </Text>
            </View>
            ) : null}
          </>
        )}

        {tab === 'search' && (
          <>
            <Text style={styles.pageTitle}>Buscar</Text>
            <View style={styles.searchBar}>
              <Text style={styles.searchIcon}>⌕</Text>
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Buscar aplicativos"
                placeholderTextColor={C.mut}
                style={styles.searchInput}
                autoFocus
                returnKeyType="search"
              />
              {query ? (
                <Pressable onPress={() => setQuery('')} hitSlop={10}>
                  <Text style={{ color: C.mut, fontSize: 18 }}>✕</Text>
                </Pressable>
              ) : null}
            </View>
            {results.length === 0 ? (
              <Text style={styles.emptyTxt}>
                Nenhum aplicativo encontrado para “{query}”. Tente pelo nome ou categoria.
              </Text>
            ) : (
              results.map((a) => appRow(a))
            )}
          </>
        )}

        {tab === 'account' && (
          <>
            <Text style={styles.pageTitle}>Conta</Text>
            {user ? (
              <View style={[styles.card, { marginTop: 12 }]}>
                <Avatar name={user.displayName || 'G'} photo={user.photoURL || undefined} size={64} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName}>{user.displayName || 'Sua conta'}</Text>
                  <Text style={styles.rowSub}>Conta Google conectada</Text>
                  <View style={[styles.installedPill, { alignSelf: 'flex-start', marginTop: 8 }]}>
                    <Text style={styles.installedPillTxt}>Login ativo</Text>
                  </View>
                </View>
              </View>
            ) : (
              <View style={[styles.card, { flexDirection: 'column', alignItems: 'stretch', gap: 12, marginTop: 12 }]}>
                <Text style={styles.rowName}>Você ainda não entrou</Text>
                <Text style={styles.rowSub}>
                  Entre com Google para baixar aplicativos e avaliar. É a mesma conta da loja no site.
                </Text>
                <Pressable style={styles.googleBtn} onPress={() => requireLogin()}>
                  <Text style={styles.googleBtnTxt}>Continuar com Google</Text>
                </Pressable>
              </View>
            )}

            {/* Seus aplicativos: só na Conta, card compacto que expande. */}
            <View style={styles.myAppsCard}>
              <Pressable
                style={({ pressed }) => [styles.myAppsHead, pressed && { opacity: 0.75 }]}
                onPress={() => setAccountAppsOpen((o) => !o)}
                accessibilityRole="button"
                accessibilityState={{ expanded: accountAppsOpen }}
                accessibilityLabel="Seus aplicativos"
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName}>Seus aplicativos</Text>
                  <Text style={styles.rowSub}>
                    {installedMine.length} instalado{installedMine.length === 1 ? '' : 's'}
                    {accountAppsOpen ? '' : ' · toque para ver'}
                  </Text>
                </View>
                {!accountAppsOpen
                  ? installedMine.slice(0, 3).map((a) => (
                      <AppIcon key={a.id} app={a} size={38} />
                    ))
                  : null}
                <CircleArrow open={accountAppsOpen} direction="down" />
              </Pressable>
              <AnimatedCollapse open={accountAppsOpen}>
                <View>
                  {installedMine.length === 0 ? (
                    <Text style={[styles.rowSub, { paddingVertical: 12 }]}>
                      Nenhum aplicativo da loja detectado neste celular ainda.
                    </Text>
                  ) : (
                    installedMine.map((a) => {
                      const info = installed[a.id];
                      const act = actionFor(a, info);
                      const isStore = a.id === 'i3-store';
                      return (
                        <View key={a.id} style={styles.myAppRow}>
                          <Pressable
                            style={styles.myAppMain}
                            onPress={() => setSelectedId(a.id)}
                            accessibilityLabel={`Ver ${a.name}`}
                          >
                            <AppIcon app={a} size={52} />
                            <View style={{ flex: 1 }}>
                              <Text style={styles.rowName}>{a.name}</Text>
                              <Text style={styles.rowSub}>
                                {act === 'update'
                                  ? `Instalado · versão ${info?.versionName ?? '—'} — versão nova ${a.version} disponível`
                                  : `Instalado · versão ${info?.versionName ?? '—'}`}
                              </Text>
                            </View>
                          </Pressable>
                          {isStore && act !== 'update' ? (
                            <View style={styles.hereBadge}>
                              <Text style={styles.hereBadgeTxt}>Você está aqui</Text>
                            </View>
                          ) : (
                            <ActionButton
                              action={act}
                              small
                              onPress={() => void onAction(a)}
                            />
                          )}
                        </View>
                      );
                    })
                  )}
                  <Text style={styles.myAppsNote}>
                    Quando sair versão nova, o botão vira ATUALIZAR.
                  </Text>
                </View>
              </AnimatedCollapse>
            </View>

            <PressScale
              style={styles.aboutCard}
              onPress={() => {
                const store = apps.find((a) => a.id === 'i3-store');
                if (store) setSelectedId(store.id);
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.rowName}>i3-Store</Text>
                <Text style={styles.rowSub}>
                  {installed['i3-store']?.installed
                    ? `Versão instalada ${installed['i3-store'].versionName ?? '—'}`
                    : 'Loja oficial dos aplicativos do Gabriel'}
                  {apps.find((a) => a.id === 'i3-store')?.version &&
                  apps.find((a) => a.id === 'i3-store')!.version !==
                    installed['i3-store']?.versionName
                    ? ` · última publicada ${apps.find((a) => a.id === 'i3-store')!.version}`
                    : ''}
                </Text>
              </View>
              <CircleArrow size={34} />
            </PressScale>

            {user ? (
              <PressScale style={styles.aboutCard} onPress={confirmSignOut}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName}>Sair da conta</Text>
                  <Text style={styles.rowSub}>Pede confirmação antes</Text>
                </View>
                <CircleArrow size={34} />
              </PressScale>
            ) : null}
          </>
        )}
      </ScrollView>

      <View style={styles.bottomNav}>
        {(
          [
            ['home', '⌂', 'Início'],
            ['search', '⌕', 'Buscar'],
            ['account', '◉', 'Conta'],
          ] as [Tab, string, string][]
        ).map(([key, icon, label]) => (
          <Pressable
            key={key}
            style={styles.navItem}
            onPress={() => setTab(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === key }}
          >
            <View style={[styles.navPill, tab === key && styles.navPillOn]}>
              <Text style={[styles.navIcon, tab === key && { color: C.green }]}>{icon}</Text>
            </View>
            <Text style={[styles.navLabel, tab === key && { color: C.green, fontWeight: '700' }]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      {selected ? (
        <View style={styles.detailOverlay}>
          <DetailScreen
            app={selected}
            installed={installed[selected.id]}
            user={user}
            onBack={() => setSelectedId(null)}
            onAction={(a) => void onAction(a)}
            onRequireLogin={() => requireLogin()}
            onSearchChip={(term) => {
              setQuery(term);
              setTab('search');
              setSelectedId(null);
            }}
            registerBack={(fn) => { detailBackRef.current = fn; }}
          />
        </View>
      ) : null}

      {renderSheets()}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.cream },
  content: { paddingHorizontal: 18, paddingTop: 52, paddingBottom: 28 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  storeName: { fontSize: 30, fontWeight: '800', color: C.ink },
  storeSub: { fontSize: 14, color: C.mut },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.white,
    borderWidth: 1, borderColor: C.lineL, borderRadius: 28, height: 56,
    paddingHorizontal: 18, marginTop: 18, marginBottom: 6,
  },
  searchIcon: { fontSize: 24, color: C.mut },
  searchHint: { fontSize: 16.5, color: C.mut },
  searchInput: { flex: 1, fontSize: 16.5, color: C.ink },
  stale: {
    backgroundColor: C.lgold, color: '#6e4e00', borderRadius: 14, padding: 12,
    fontSize: 13.5, marginTop: 12, lineHeight: 18,
  },
  featured: {
    backgroundColor: C.white, borderWidth: 1, borderColor: C.lineL, borderRadius: 24,
    padding: 18, marginTop: 16,
  },
  featuredTag: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  goldDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: C.gold },
  featuredTagTxt: { color: C.gold, fontWeight: '800', letterSpacing: 1.2, fontSize: 13 },
  featuredHead: { flexDirection: 'row', gap: 16, marginTop: 14, alignItems: 'center' },
  featuredName: { fontSize: 26, fontWeight: '800', color: C.ink },
  featuredFoot: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16,
  },
  installedPill: { backgroundColor: C.greenSoft, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 8 },
  installedPillTxt: { color: C.green, fontWeight: '700', fontSize: 13.5 },
  pageTitle: { fontSize: 30, fontWeight: '800', color: C.ink, marginBottom: 6 },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.white,
    borderWidth: 1, borderColor: C.lineL, borderRadius: 20, padding: 14, marginBottom: 12,
  },
  rowName: { fontSize: 18, fontWeight: '700', color: C.ink },
  rowSub: { fontSize: 14, color: C.mut, marginTop: 2, lineHeight: 19 },
  emptyTxt: { color: C.mut, fontSize: 15.5, textAlign: 'center', marginTop: 34, lineHeight: 22 },
  aboutCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.white,
    borderWidth: 1, borderColor: C.lineL, borderRadius: 20, padding: 16, marginTop: 14,
  },
  detailOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: C.white, elevation: 6,
  },
  soonTitle: { fontSize: 17, fontWeight: '700', color: C.mut, marginTop: 26, marginBottom: 12 },
  soonRow: { flexDirection: 'row', gap: 12 },
  soonCard: {
    flex: 1, backgroundColor: C.white, borderWidth: 1, borderColor: C.lineL,
    borderRadius: 20, padding: 14,
  },
  soonHead: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between',
  },
  soonBadge: {
    backgroundColor: '#eeece4', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3,
  },
  soonBadgeTxt: { color: C.mut, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.4 },
  soonName: { fontSize: 16.5, fontWeight: '700', color: '#4a4f4a', marginTop: 12 },
  soonCat: { fontSize: 13.5, color: C.mut, marginTop: 3 },
  updateCard: {
    backgroundColor: C.white, borderWidth: 1.5, borderColor: C.gold,
    borderRadius: 24, padding: 18, marginTop: 16,
  },
  whatsCard: {
    backgroundColor: C.creamCard, borderWidth: 1, borderColor: C.lineL,
    borderRadius: 24, padding: 18, marginTop: 16,
  },
  updateTag: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  updateTagTxt: { color: C.gold, fontWeight: '800', letterSpacing: 1.2, fontSize: 13 },
  updateHead: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  updateName: { fontSize: 22, fontWeight: '800', color: C.ink },
  progressRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end',
    marginTop: 16,
  },
  progressLabel: { fontSize: 14.5, color: C.ink, fontWeight: '600', flex: 1 },
  progressPct: { fontSize: 24, fontWeight: '800', color: C.green },
  barTrack: {
    height: 14, borderRadius: 7, backgroundColor: '#e8e6dc',
    overflow: 'hidden', marginTop: 8,
  },
  barFill: { height: '100%', borderRadius: 7, backgroundColor: C.green },
  updateError: { fontSize: 14, color: C.danger, marginTop: 12, lineHeight: 19 },
  updateActions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  btnOutline: {
    height: 50, borderRadius: 25, borderWidth: 1.5, borderColor: C.mut,
    alignItems: 'center', justifyContent: 'center',
  },
  btnOutlineTxt: { fontSize: 16, fontWeight: '600', color: C.ink },
  btnMain: {
    height: 50, borderRadius: 25, backgroundColor: C.green,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20,
  },
  btnDisabled: { backgroundColor: '#cdcdc6' },
  btnMainTxt: { fontSize: 16, fontWeight: '700', color: '#fff' },
  updateLink: { color: C.green, fontWeight: '700', fontSize: 15, textAlign: 'center' },
  whatsHeading: {
    fontSize: 15, fontWeight: '800', color: C.green, marginTop: 14, marginBottom: 4,
  },
  whatsRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  whatsDot: {
    width: 7, height: 7, borderRadius: 4, backgroundColor: C.gold, marginTop: 7,
  },
  whatsTxt: { flex: 1, fontSize: 14.5, color: C.ink, lineHeight: 20 },
  noticeCard: {
    backgroundColor: C.lgold, borderRadius: 20, padding: 18, marginTop: 22,
  },
  noticeTitle: { fontSize: 17, fontWeight: '800', color: '#6e4e00' },
  noticeTxt: { color: '#6e4e00', fontSize: 14.5, lineHeight: 20, marginTop: 6 },
  myAppsCard: {
    backgroundColor: C.white, borderWidth: 1, borderColor: C.lineL,
    borderRadius: 20, paddingHorizontal: 16, paddingVertical: 6, marginTop: 4,
  },
  myAppsHead: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12,
  },
  myAppRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderTopWidth: 1, borderTopColor: C.lineL, paddingVertical: 12,
  },
  myAppMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  myAppsNote: { color: C.mut, fontSize: 13.5, paddingVertical: 12 },
  hereBadge: {
    backgroundColor: C.greenSoft, borderRadius: 16,
    paddingHorizontal: 14, paddingVertical: 8,
  },
  hereBadgeTxt: { color: C.green, fontWeight: '700', fontSize: 12.5 },
  bottomNav: {
    flexDirection: 'row', backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.lineL,
    paddingTop: 8, paddingBottom: 18,
  },
  navItem: { flex: 1, alignItems: 'center', gap: 2 },
  navPill: { paddingHorizontal: 22, paddingVertical: 4, borderRadius: 18 },
  navPillOn: { backgroundColor: C.greenSoft },
  navIcon: { fontSize: 22, color: C.mut },
  navLabel: { fontSize: 13, color: C.mut },
  loginTitle: { fontSize: 21, fontWeight: '800', color: C.ink, marginTop: 14 },
  loginTxt: { color: C.mut, fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 8 },
  googleBtn: {
    marginTop: 18, height: 52, borderRadius: 26, backgroundColor: C.green,
    alignItems: 'center', justifyContent: 'center',
  },
  googleBtnTxt: { color: '#fff', fontWeight: '700', fontSize: 16.5 },
  cancelTxt: { color: C.mut, fontWeight: '600', fontSize: 15.5, textAlign: 'center' },
});
