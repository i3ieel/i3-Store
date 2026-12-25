// i3-Store — loja oficial dos aplicativos do Gabriel.
// Home clara compacta (prévia aprovada), página do aplicativo escura,
// download dentro da loja com progresso real e instalação confirmada pelo
// Android. Versões vêm do /api/catalog (releases do GitHub), nunca fixas.
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, AppState, BackHandler, Pressable, RefreshControl,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { loadCatalog } from './src/api';
import { ActionButton, AppIcon, Avatar, Logo, Sheet } from './src/components';
import { DetailScreen } from './src/DetailScreen';
import { DownloadSheet } from './src/DownloadSheet';
import {
  friendlyAuthError, signInWithGoogle, signOutAll, watchAuth, type CloudUser,
} from './src/firebase';
import { actionFor, nativeAvailable, openInstalledApp, refreshInstalled } from './src/installed';
import { metaOf } from './src/meta';
import { notifyUpdates } from './src/notifications';
import { C } from './src/theme';
import type { Catalog, CatalogApp, InstalledInfo } from './src/types';
import { fmtDate, norm } from './src/utils';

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
      if (selectedId) { setSelectedId(null); return true; }
      if (tab !== 'home') { setTab('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [downloadApp, loginOpen, selectedId, tab]);

  const doLogin = useCallback(async () => {
    setLoginBusy(true);
    try {
      await signInWithGoogle();
      setLoginOpen(false);
      if (pendingDownload) {
        setDownloadApp(pendingDownload);
        setPendingDownload(null);
      }
    } catch (e) {
      Alert.alert('Entrar', friendlyAuthError(e));
    } finally {
      setLoginBusy(false);
    }
  }, [pendingDownload]);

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
    return apps.filter(
      (a) => norm(a.name).includes(q) || norm(a.category).includes(q),
    );
  }, [apps, query]);

  const staleNote =
    offline || catalog?.source === 'stale' || catalog?.source === 'fallback'
      ? 'Catálogo desatualizado ou sem internet: mostrando a última versão conhecida. Puxe para atualizar.'
      : catalog?.source === 'cache'
        ? `Catálogo de ${fmtDate(catalog.generatedAt)} (cache do servidor).`
        : null;

  if (selected) {
    return (
      <View style={{ flex: 1, backgroundColor: C.dark }}>
        <StatusBar style="light" />
        <DetailScreen
          app={selected}
          installed={installed[selected.id]}
          user={user}
          onBack={() => setSelectedId(null)}
          onAction={(a) => void onAction(a)}
          onRequireLogin={() => requireLogin()}
        />
        {renderSheets()}
      </View>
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

  function appRow(app: CatalogApp, darkCard = false) {
    const info = installed[app.id];
    const action = actionFor(app, info);
    return (
      <Pressable
        key={app.id}
        style={[styles.card, darkCard && styles.cardDark]}
        onPress={() => setSelectedId(app.id)}
      >
        <AppIcon app={app} size={60} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowName, darkCard && { color: '#fff' }]}>{app.name}</Text>
          <Text style={[styles.rowSub, darkCard && { color: '#bedccf' }]}>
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
        <ActionButton action={action} small onPress={() => void onAction(app)} dark={darkCard} />
      </Pressable>
    );
  }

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
                    {featured.version ? (
                      <Text style={styles.rowSub}>Versão {featured.version} · {fmtDate(featured.releasedAt)}</Text>
                    ) : null}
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
                <Text style={styles.sectionTitle}>Em breve · próximos aplicativos</Text>
                {soon.map((a) => appRow(a))}
              </>
            )}

            <Text style={styles.sectionTitle}>Seus aplicativos</Text>
            {mine.map((a) => appRow(a, true))}
            <Text style={styles.footNote}>
              Quando sair versão nova, o botão vira ATUALIZAR e a i3-Store avisa por notificação.
            </Text>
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
              <View style={styles.card}>
                <Avatar name={user.displayName || 'G'} photo={user.photoURL || undefined} size={64} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName}>{user.displayName || 'Sua conta'}</Text>
                  <Text style={styles.rowSub}>{user.email || ''}</Text>
                </View>
              </View>
            ) : (
              <View style={[styles.card, { flexDirection: 'column', alignItems: 'stretch', gap: 12 }]}>
                <Text style={styles.rowName}>Você ainda não entrou</Text>
                <Text style={styles.rowSub}>
                  Entre com Google para baixar aplicativos e avaliar. É a mesma conta da loja no site.
                </Text>
                <Pressable style={styles.googleBtn} onPress={() => requireLogin()}>
                  <Text style={styles.googleBtnTxt}>Continuar com Google</Text>
                </Pressable>
              </View>
            )}

            <Text style={styles.sectionTitle}>Seus aplicativos</Text>
            {mine.map((a) => appRow(a, true))}

            <View style={styles.aboutCard}>
              <Logo size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowName}>i3-Store</Text>
                <Text style={styles.rowSub}>
                  {installed['i3-store']?.installed
                    ? `Versão instalada ${installed['i3-store'].versionName ?? '—'}`
                    : 'Loja oficial dos aplicativos do Gabriel'}
                  {apps.find((a) => a.id === 'i3-store')?.version
                    ? ` · última publicada ${apps.find((a) => a.id === 'i3-store')!.version}`
                    : ''}
                </Text>
              </View>
            </View>

            {user ? (
              <Pressable style={styles.signOutBtn} onPress={confirmSignOut}>
                <Text style={styles.signOutTxt}>Sair da conta</Text>
              </Pressable>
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
  sectionTitle: { fontSize: 19, fontWeight: '800', color: C.ink, marginTop: 26, marginBottom: 12 },
  pageTitle: { fontSize: 30, fontWeight: '800', color: C.ink, marginBottom: 6 },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.white,
    borderWidth: 1, borderColor: C.lineL, borderRadius: 20, padding: 14, marginBottom: 12,
  },
  cardDark: { backgroundColor: C.dgreen, borderColor: C.dgreen },
  rowName: { fontSize: 18, fontWeight: '700', color: C.ink },
  rowSub: { fontSize: 14, color: C.mut, marginTop: 2, lineHeight: 19 },
  footNote: { color: C.mut, fontSize: 14, lineHeight: 20, marginTop: 6 },
  emptyTxt: { color: C.mut, fontSize: 15.5, textAlign: 'center', marginTop: 34, lineHeight: 22 },
  aboutCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.white,
    borderWidth: 1, borderColor: C.lineL, borderRadius: 20, padding: 14, marginTop: 8,
  },
  signOutBtn: {
    marginTop: 22, height: 50, borderRadius: 25, borderWidth: 1.5, borderColor: C.danger,
    alignItems: 'center', justifyContent: 'center',
  },
  signOutTxt: { color: C.danger, fontWeight: '700', fontSize: 16 },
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
