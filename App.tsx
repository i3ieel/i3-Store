// i3-Store — loja oficial dos aplicativos do Gabriel.
// Home compacta, página do aplicativo, download dentro da loja com
// progresso real e instalação confirmada pelo Android. Versões vêm do
// /api/catalog (releases do GitHub), nunca fixas. Claro/escuro, temas
// festivos/de estação, plano de fundo e animações de tela: src/theme.ts,
// src/Settings.tsx e src/SeasonalFX.tsx.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path } from 'react-native-svg';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, AppState, BackHandler, Easing,
  Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  useWindowDimensions,
} from 'react-native';
import { loadCatalog } from './src/api';
import {
  ActionButton, AnimatedCollapse, AppIcon, Avatar, CircleArrow,
  CollapseOut, SlideIn, isReducedMotion, Logo, PressScale, Sheet, UpdateDot,
} from './src/components';
import { DialogHost, showConfirm, showInfo } from './src/dialog';
import { DetailScreen } from './src/DetailScreen';
import {
  cancelDownload, clearDownload, installDownload, openInstallPermission,
  startDownload, useDownloads,
} from './src/downloads';
import { DownloadSheet } from './src/DownloadSheet';
import {
  friendlyAuthError, signInWithGoogle, signOutAll, watchAuth, type CloudUser,
} from './src/firebase';
import {
  actionFor, nativeAvailable, openInstalledApp, refreshInstalled, storeHasUpdate,
} from './src/installed';
import { metaOf } from './src/meta';
import { notifyUpdates } from './src/notifications';
import { SeasonalFX } from './src/SeasonalFX';
import {
  AppBackground, AppInfoScreen, GearButton, PersonalizationScreen,
  SettingsScreen, SunMoonToggle,
} from './src/Settings';
import { ThemeProvider, useTheme, type Palette } from './src/theme';
import { fmtMB, parseReleaseNotes } from './src/utils';
import {
  BUNDLED_NOTES, CURRENT_VERSION, markWhatsNewSeen, shouldShowWhatsNew,
} from './src/whatsnew';
import type { Catalog, CatalogApp, InstalledInfo } from './src/types';
import { cmpVersion, fmtDate, norm } from './src/utils';

type Tab = 'home' | 'account';
type SettingsPage = 'settings' | 'personalization' | 'appinfo' | null;

const NOTIF_CARD_KEY = 'i3store:notif-card:v1';

export default function App() {
  return (
    <ThemeProvider>
      <StoreApp />
    </ThemeProvider>
  );
}

/** Entrada suave de cards (fade + subida leve), fora do componente para
 *  não remontar a cada render (ex.: progresso do download). */
function FadeSlide({ children }: { children: React.ReactNode }) {
  const [anim] = useState(() => new Animated.Value(0));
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
          translateY: anim.interpolate({
            inputRange: [0, 1], outputRange: [14, 0],
          }),
        }],
      }}
    >
      {children}
    </Animated.View>
  );
}

/** Lupa desenhada com Views. */
function SearchIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 22, height: 22 }}>
      <View style={{
        position: 'absolute', width: 15, height: 15, borderRadius: 8,
        borderWidth: 2.4, borderColor: color, top: 1, left: 1,
      }} />
      <View style={{
        position: 'absolute', width: 8, height: 2.6, borderRadius: 2,
        backgroundColor: color, bottom: 2.5, right: 0.5,
        transform: [{ rotate: '45deg' }],
      }} />
    </View>
  );
}

/** X desenhado com Views (limpar a busca). */
function ClearIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
      {[45, -45].map((deg) => (
        <View
          key={deg}
          style={{
            position: 'absolute', width: 14, height: 2.4, borderRadius: 2,
            backgroundColor: color, transform: [{ rotate: `${deg}deg` }],
          }}
        />
      ))}
    </View>
  );
}

/** Casa desenhada: contorno quando inativa, preenchida quando ativa. */
function HomeIcon({ color, filled }: { color: string; filled: boolean }) {
  return (
    <View style={{ width: 26, height: 24, alignItems: 'center' }}>
      {/* telhado */}
      <View style={{
        position: 'absolute', width: 15, height: 3.4, borderRadius: 2,
        backgroundColor: color, top: 3, left: 0.5,
        transform: [{ rotate: '-42deg' }],
      }} />
      <View style={{
        position: 'absolute', width: 15, height: 3.4, borderRadius: 2,
        backgroundColor: color, top: 3, right: 0.5,
        transform: [{ rotate: '42deg' }],
      }} />
      {/* corpo */}
      <View style={{
        position: 'absolute', bottom: 0, width: 17, height: 13,
        borderTopLeftRadius: 2, borderTopRightRadius: 2,
        ...(filled
          ? { backgroundColor: color }
          : {
              borderLeftWidth: 2.6, borderRightWidth: 2.6,
              borderBottomWidth: 2.6, borderColor: color,
            }),
      }} />
    </View>
  );
}

/** Pessoa desenhada: cabeça + ombros, contorno ou preenchida. */
function PersonIcon({ color, filled }: { color: string; filled: boolean }) {
  return (
    <View style={{ width: 26, height: 24, alignItems: 'center' }}>
      <View style={{
        width: 10, height: 10, borderRadius: 5,
        ...(filled
          ? { backgroundColor: color }
          : { borderWidth: 2.6, borderColor: color }),
      }} />
      <View style={{
        position: 'absolute', bottom: 0, width: 20, height: 11,
        borderTopLeftRadius: 10, borderTopRightRadius: 10,
        ...(filled
          ? { backgroundColor: color }
          : {
              borderLeftWidth: 2.6, borderRightWidth: 2.6,
              borderTopWidth: 2.6, borderColor: color,
            }),
      }} />
    </View>
  );
}

/** Sino desenhado para o card de primeiro acesso. */
function BellIcon({ color, dotColor }: { color: string; dotColor: string }) {
  return (
    <View style={{ width: 34, height: 38, alignItems: 'center' }}>
      <View style={{
        width: 26, height: 26, backgroundColor: color,
        borderTopLeftRadius: 13, borderTopRightRadius: 13,
        borderBottomLeftRadius: 4, borderBottomRightRadius: 4,
      }} />
      <View style={{
        width: 30, height: 4, borderRadius: 2, backgroundColor: color,
        marginTop: 1,
      }} />
      <View style={{
        width: 9, height: 9, borderRadius: 5, backgroundColor: dotColor,
        marginTop: 3,
      }} />
    </View>
  );
}

/**
 * Ícone Power vermelho (sair da conta), desenhado em vetor: arco
 * aberto em cima com o traço vertical no meio. Fica no card do
 * perfil, ao lado do sol/lua e da engrenagem; tocar abre a mesma
 * confirmação de antes. Entrada com pop suave e toque com escala.
 */
function PowerButton({ onPress }: { onPress: () => void }) {
  const scale = useState(() => new Animated.Value(0.6))[0];
  const opacity = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1, speed: 24, bounciness: 8, useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1, duration: isReducedMotion() ? 0 : 260,
        easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }),
    ]).start();
  }, [scale, opacity]);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() =>
        Animated.spring(scale, {
          toValue: 0.86, speed: 60, bounciness: 4, useNativeDriver: true,
        }).start()
      }
      onPressOut={() =>
        Animated.spring(scale, {
          toValue: 1, speed: 34, bounciness: 9, useNativeDriver: true,
        }).start()
      }
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel="Sair da conta"
      style={{
        width: 40, height: 40, alignItems: 'center', justifyContent: 'center',
      }}
    >
      <Animated.View style={{ opacity, transform: [{ scale }] }}>
        <Svg width={21} height={21} viewBox="0 0 24 24">
          <Path
            d="M12 2.8v8.4"
            stroke="#e03a2b" strokeWidth={2.7} strokeLinecap="round" fill="none"
          />
          <Path
            d="M6.3 5.6a8.2 8.2 0 1 0 11.4 0"
            stroke="#e03a2b" strokeWidth={2.7} strokeLinecap="round" fill="none"
          />
        </Svg>
      </Animated.View>
    </Pressable>
  );
}

function StoreApp() {
  const { C, mode } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [tab, setTab] = useState<Tab>('home');
  const [settingsPage, setSettingsPage] = useState<SettingsPage>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loading, setLoading] = useState(true);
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
  const [whatsNewClosing, setWhatsNewClosing] = useState(false);
  const [pendingHome, setPendingHome] = useState(false);
  const [notifCard, setNotifCard] = useState(false);
  const downloads = useDownloads();
  // Voltar interno da página do aplicativo (Detalhes) tem prioridade.
  const detailBackRef = useRef<(() => boolean) | null>(null);

  /* ----- Animação de ir E voltar (v1.0.6) -----
   * Página do aplicativo e Configurações deslizam da direita ao
   * abrir e voltam deslizando para a direita ao fechar (antes o
   * voltar era um corte seco: a camada desmontava na hora). A
   * camada fica montada durante a saída, sem receber toques, para
   * a tela de trás já responder; reabrir no meio da saída cancela o
   * fechamento e desliza de volta. Respeita "reduzir movimento". */
  const { width: SCREEN_W } = useWindowDimensions();
  const selectedIdRef = useRef<string | null>(null);
  useEffect(() => { selectedIdRef.current = selectedId; }, [selectedId]);
  const detailAnim = useState(() => new Animated.Value(0))[0];
  const [detailClosing, setDetailClosing] = useState(false);
  const detailClosingRef = useRef(false);
  const openDetail = useCallback(
    (id: string) => {
      if (detailClosingRef.current) {
        detailClosingRef.current = false;
        setDetailClosing(false);
      }
      if (!selectedIdRef.current) {
        detailAnim.setValue(isReducedMotion() ? 1 : 0);
      }
      setSelectedId(id);
      Animated.timing(detailAnim, {
        toValue: 1, duration: isReducedMotion() ? 0 : 320,
        easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }).start();
    },
    [detailAnim],
  );
  const closeDetail = useCallback(() => {
    if (!selectedIdRef.current || detailClosingRef.current) return;
    detailClosingRef.current = true;
    setDetailClosing(true);
    Animated.timing(detailAnim, {
      toValue: 0, duration: isReducedMotion() ? 0 : 270,
      easing: Easing.in(Easing.cubic), useNativeDriver: true,
    }).start(({ finished }) => {
      if (!finished) return;
      detailClosingRef.current = false;
      setDetailClosing(false);
      setSelectedId(null);
    });
  }, [detailAnim]);

  const settingsAnim = useState(() => new Animated.Value(0))[0];
  const [settingsMounted, setSettingsMounted] = useState(false);
  const settingsMountedRef = useRef(false);
  const settingsClosingRef = useRef(false);
  const [settingsClosing, setSettingsClosing] = useState(false);
  const openSettings = useCallback(() => {
    if (settingsClosingRef.current) {
      settingsClosingRef.current = false;
      setSettingsClosing(false);
    }
    if (!settingsMountedRef.current) {
      settingsAnim.setValue(isReducedMotion() ? 1 : 0);
    }
    settingsMountedRef.current = true;
    setSettingsMounted(true);
    setSettingsPage('settings');
    Animated.timing(settingsAnim, {
      toValue: 1, duration: isReducedMotion() ? 0 : 320,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start();
  }, [settingsAnim]);
  const closeSettings = useCallback(() => {
    if (!settingsMountedRef.current || settingsClosingRef.current) return;
    settingsClosingRef.current = true;
    setSettingsClosing(true);
    Animated.timing(settingsAnim, {
      toValue: 0, duration: isReducedMotion() ? 0 : 270,
      easing: Easing.in(Easing.cubic), useNativeDriver: true,
    }).start(({ finished }) => {
      if (!finished) return;
      settingsClosingRef.current = false;
      setSettingsClosing(false);
      settingsMountedRef.current = false;
      setSettingsMounted(false);
      setSettingsPage(null);
    });
  }, [settingsAnim]);
  // Direção da troca interna das Configurações: subpágina entra da
  // direita; voltar para Configurações entra da esquerda.
  const prevSettingsPageRef = useRef<SettingsPage>(null);
  const settingsDepth = (pg: SettingsPage) =>
    pg === 'personalization' || pg === 'appinfo' ? 1 : 0;
  const settingsDirection: 'forward' | 'back' =
    settingsDepth(settingsPage) < settingsDepth(prevSettingsPageRef.current)
      ? 'back'
      : 'forward';
  useEffect(() => { prevSettingsPageRef.current = settingsPage; }, [settingsPage]);
  const refreshingRef = useRef(false);
  const lastCatalogKey = useRef('');
  const lastInstalledKey = useRef('');

  const apps = catalog?.apps ?? [];
  const selected = apps.find((a) => a.id === selectedId) ?? null;

  // Atualização silenciosa: sem spinner nem salto — só troca os dados
  // quando algo mudou de verdade.
  const refreshAll = useCallback(async (notify = true) => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    try {
      const { catalog: cat } = await loadCatalog();
      const key = JSON.stringify(cat.apps);
      if (key !== lastCatalogKey.current) {
        lastCatalogKey.current = key;
        setCatalog(cat);
      }
      const inst = await refreshInstalled(cat.apps);
      const instKey = JSON.stringify(inst);
      if (instKey !== lastInstalledKey.current) {
        lastInstalledKey.current = instKey;
        setInstalled(inst);
      }
      setLoading(false);
      if (notify) void notifyUpdates(cat.apps, inst);
    } finally {
      refreshingRef.current = false;
    }
  }, []);

  useEffect(() => {
    void refreshAll();
    const unsub = watchAuth(setUser);
    // "O que mudou": uma vez ao abrir a versão nova instalada.
    void shouldShowWhatsNew().then(setWhatsNewOpen);
    return unsub;
  }, [refreshAll]);

  // Ao voltar ao app e a cada 60s em primeiro plano: relê catálogo e
  // instalados em silêncio (ex.: depois de instalar, versão nova sai).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refreshAll();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void refreshAll(false);
    }, 60000);
    return () => { sub.remove(); clearInterval(timer); };
  }, [refreshAll]);

  // Primeiro acesso: card de avisos de versão nova + permissão, uma vez.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const seen = await AsyncStorage.getItem(NOTIF_CARD_KEY);
        if (seen) return;
        const perm = await Notifications.getPermissionsAsync();
        if (perm.status === 'granted') {
          await AsyncStorage.setItem(NOTIF_CARD_KEY, '1').catch(() => {});
          return;
        }
        // Pequena espera para a tela inicial assentar antes do card.
        setTimeout(() => { if (alive) setNotifCard(true); }, 650);
      } catch {}
    })();
    return () => { alive = false; };
  }, []);

  // Card de avisos entra e SAI suave (fundo + escala), sem corte seco.
  const notifAnim = useState(() => new Animated.Value(0))[0];
  const notifClosingRef = useRef(false);
  useEffect(() => {
    if (!notifCard) return;
    notifClosingRef.current = false;
    notifAnim.setValue(isReducedMotion() ? 1 : 0);
    Animated.timing(notifAnim, {
      toValue: 1, duration: isReducedMotion() ? 0 : 300,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start();
  }, [notifCard, notifAnim]);

  const answerNotifCard = useCallback(async (allow: boolean) => {
    if (notifClosingRef.current) return;
    notifClosingRef.current = true;
    await new Promise<void>((resolve) => {
      Animated.timing(notifAnim, {
        toValue: 0, duration: isReducedMotion() ? 0 : 220,
        easing: Easing.in(Easing.cubic), useNativeDriver: true,
      }).start(() => resolve());
    });
    setNotifCard(false);
    await AsyncStorage.setItem(NOTIF_CARD_KEY, '1').catch(() => {});
    if (!allow) return;
    try {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('atualizacoes', {
          name: 'Atualizações de aplicativos',
          importance: Notifications.AndroidImportance.DEFAULT,
        });
      }
      await Notifications.requestPermissionsAsync();
    } catch {}
  }, [notifAnim]);

  // Toque na notificação de versão nova abre a página do aplicativo.
  useEffect(() => {
    const open = (data: any) => {
      const id = data?.appId;
      if (typeof id === 'string') openDetail(id);
    };
    const sub = Notifications.addNotificationResponseReceivedListener((r) =>
      open(r.notification.request.content.data),
    );
    Notifications.getLastNotificationResponseAsync()
      .then((r) => r && open(r.notification.request.content.data))
      .catch(() => {});
    return () => sub.remove();
  }, [openDetail]);

  // Voltar do Android fecha só a camada de cima (folhas/galeria são Modals
  // com onRequestClose próprio). Personalização volta para Configurações,
  // Configurações volta para a Conta.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Saída animada em andamento: o voltar não atravessa para a
      // camada de trás nem fecha o aplicativo no meio do deslize.
      if (detailClosingRef.current || settingsClosingRef.current) return true;
      if (downloadApp) { setDownloadApp(null); return true; }
      if (loginOpen) { setLoginOpen(false); return true; }
      if (settingsPage === 'personalization' || settingsPage === 'appinfo') {
        setSettingsPage('settings');
        return true;
      }
      if (settingsPage === 'settings') { closeSettings(); return true; }
      if (detailBackRef.current?.()) return true;
      if (selectedId) { closeDetail(); return true; }
      if (tab !== 'home') { setTab('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [downloadApp, loginOpen, settingsPage, selectedId, tab, closeDetail, closeSettings]);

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
      void showInfo('Entrar', friendlyAuthError(e));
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
          void showInfo(
            app.name,
            nativeAvailable
              ? 'Não consegui abrir o aplicativo. Ele pode ter sido desinstalado — volte à tela inicial para a loja conferir de novo.'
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

  const confirmSignOut = useCallback(async () => {
    const ok = await showConfirm({
      title: 'Sair da conta?',
      message: 'Você continua podendo navegar, mas baixar e avaliar pede login de novo.',
      cancelLabel: 'Cancelar',
      confirmLabel: 'Sair',
      destructive: true,
      icon: 'exit',
    });
    if (ok) void signOutAll().catch(() => {});
  }, []);

  // Própria i3-Store: versão nova no catálogo mostra o card de nova
  // versão na tela inicial e acende a bolinha-guia dourada no ícone
  // Início (para quem está na Conta voltar para lá); some quando
  // estiver atualizada. Atualizar é só na tela inicial.
  const storeApp = apps.find((a) => a.id === 'i3-store') ?? null;
  const hasStoreUpdate = storeHasUpdate(storeApp);
  const storeInstalledVersion =
    installed['i3-store']?.versionName ?? CURRENT_VERSION;
  const catalogKnown = !!catalog && catalog.source !== 'fallback' && !!storeApp?.version;

  // A própria loja não entra na listagem da tela inicial (já está
  // baixada/instalada); ela só aparece no card de nova versão quando
  // houver atualização. Busca e recomendados seguem a mesma regra.
  const featured =
    apps.find((a) => a.featured && !a.soon && a.id !== 'i3-store') ??
    apps.find((a) => !a.soon && a.id !== 'i3-store');
  const soon = apps.filter((a) => a.soon);
  const mine = apps.filter((a) => !a.soon);
  // Menu inicial: todos os aplicativos disponíveis (menos o destaque,
  // que já tem card próprio) — aplicativo novo do catálogo aparece aqui
  // sozinho, não só em recomendados/busca.
  const available = mine.filter(
    (a) => a.id !== featured?.id && a.id !== 'i3-store',
  );
  const searching = query.trim().length > 0;
  const results = useMemo(() => {
    const q = norm(query);
    if (!q) return apps.filter((a) => a.id !== 'i3-store');
    return apps.filter((a) => {
      if (a.id === 'i3-store') return false;
      const meta = metaOf(a);
      return (
        norm(a.name).includes(q) ||
        norm(a.category).includes(q) ||
        norm(meta.chip ?? '').includes(q) ||
        norm(meta.tagline).includes(q) ||
        (q === 'gratis' && !a.soon)
      );
    });
  }, [apps, query]);

  /* ----- Card de nova versão na tela inicial (estilo Minha Escala) ----- */
  const updates = apps.filter(
    (a) =>
      actionFor(a, installed[a.id]) === 'update' ||
      (a.id === 'i3-store' && hasStoreUpdate),
  );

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
            onPress={() => openDetail(app.id)}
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
                  <ActivityIndicator color={C.onAccent} />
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
      <CollapseOut active={whatsNewClosing}>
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
              // Encolhe e desvanece; os cards de baixo sobem sem salto.
              setWhatsNewClosing(true);
              void markWhatsNewSeen();
              setTimeout(() => {
                setWhatsNewOpen(false);
                setWhatsNewClosing(false);
              }, isReducedMotion() ? 0 : 360);
            }}
          >
            <Text style={styles.btnMainTxt}>Entendi</Text>
          </PressScale>
        </View>
      </FadeSlide>
      </CollapseOut>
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
              <ActivityIndicator color={C.onAccent} />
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
      <PressScale key={app.id} style={styles.card} onPress={() => openDetail(app.id)}>
        <AppIcon app={app} size={60} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[styles.rowName, { flexShrink: 1 }]} numberOfLines={1}>{app.name}</Text>
            {app.beta ? (
              <View style={[styles.betaBadge, { flexShrink: 0 }]}>
                <Text style={styles.betaBadgeTxt}>BETA</Text>
              </View>
            ) : null}
          </View>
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

  // Mini-ícones de "Seus aplicativos" desvanecem/encolhem junto com
  // a expansão (antes sumiam de uma vez e o cabeçalho pulava).
  const accountIconsAnim = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(accountIconsAnim, {
      toValue: accountAppsOpen ? 1 : 0,
      duration: isReducedMotion() ? 0 : 300,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [accountAppsOpen, accountIconsAnim]);

  /* ----- barra inferior: só Início e Conta, pill animada ----- */
  const [navWidth, setNavWidth] = useState(0);
  const [pillX] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(pillX, {
      toValue: tab === 'home' ? 0 : 1,
      duration: isReducedMotion() ? 0 : 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [tab, pillX]);
  const pillLeft = pillX.interpolate({
    inputRange: [0, 1],
    outputRange: [
      navWidth / 4 - 34,
      (navWidth * 3) / 4 - 34,
    ],
  });

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <AppBackground />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Troca de aba deslizando na direção da navegação: Conta
            entra da direita, voltar ao Início entra da esquerda. */}
        <SlideIn key={tab} direction={tab === 'account' ? 'forward' : 'back'}>
        {tab === 'home' && (
          <>
            <View style={styles.header}>
              <Logo size={54} />
              <View style={{ flex: 1 }}>
                <Text style={styles.storeName}>i3-Store</Text>
                <Text style={styles.storeSub}>Loja oficial dos seus aplicativos</Text>
              </View>
              {/* Toque no perfil abre a Conta — nunca desconecta direto. */}
              <Pressable
                onPress={() => setTab('account')}
                accessibilityLabel="Minha conta"
              >
                <Avatar name={user?.displayName || 'G'} photo={user?.photoURL || undefined} size={46} />
              </Pressable>
            </View>

            {/* Busca no topo da Home, filtrando aqui mesmo. */}
            <View style={styles.searchBar}>
              <SearchIcon color={C.mut} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Buscar aplicativos"
                placeholderTextColor={C.mut}
                style={styles.searchInput}
                returnKeyType="search"
                accessibilityLabel="Buscar aplicativos"
              />
              {query ? (
                <Pressable
                  onPress={() => setQuery('')}
                  hitSlop={10}
                  accessibilityLabel="Limpar busca"
                >
                  <ClearIcon color={C.mut} />
                </Pressable>
              ) : null}
            </View>

            {loading ? (
              <ActivityIndicator color={C.green} style={{ marginTop: 30 }} />
            ) : searching ? (
              results.length === 0 ? (
                <Text style={styles.emptyTxt}>
                  Nenhum aplicativo encontrado para “{query}”. Tente pelo nome ou categoria.
                </Text>
              ) : (
                <View style={{ marginTop: 10 }}>{results.map((a) => appRow(a))}</View>
              )
            ) : (
              <>
                {whatsNewOpen ? whatsNewCard() : null}
                {updates.map((a) => updateCard(a))}

                {featured ? (
                  <View style={styles.featured}>
                    <View style={styles.featuredTag}>
                      <View style={styles.goldDot} />
                      <Text style={styles.featuredTagTxt}>DESTAQUE</Text>
                    </View>
                    <Pressable style={styles.featuredHead} onPress={() => openDetail(featured.id)}>
                      <AppIcon app={featured} size={84} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.featuredName}>{featured.name}</Text>
                        <Text style={styles.rowSub}>{metaOf(featured).tagline}</Text>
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

                {available.length > 0 && (
                  <>
                    <Text style={styles.soonTitle}>Aplicativos</Text>
                    {available.map((a) => appRow(a))}
                  </>
                )}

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
              </>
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
                  <Text style={styles.rowName} numberOfLines={1}>
                    {user.displayName || 'Sua conta'}
                  </Text>
                  <Text style={styles.rowSub}>Conta Google conectada</Text>
                  <View style={[styles.installedPill, { alignSelf: 'flex-start', marginTop: 8 }]}>
                    <Text style={styles.installedPillTxt}>Login ativo</Text>
                  </View>
                </View>
                {/* Sol/lua, engrenagem e Power (sair) pequenos, na
                    mesma linha do card do perfil. */}
                <View style={styles.accountTools}>
                  <SunMoonToggle />
                  <GearButton onPress={openSettings} />
                  <PowerButton onPress={() => void confirmSignOut()} />
                </View>
              </View>
            ) : (
              <View style={[styles.card, { flexDirection: 'column', alignItems: 'stretch', gap: 12, marginTop: 12 }]}>
                <View style={styles.accountHeadRow}>
                  <Text style={[styles.rowName, { flex: 1 }]}>Você ainda não entrou</Text>
                  <View style={styles.accountTools}>
                    <SunMoonToggle />
                    <GearButton onPress={openSettings} />
                  </View>
                </View>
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
                </View>
                {installedMine.length > 0 ? (
                  <Animated.View
                    pointerEvents="none"
                    style={{
                      flexDirection: 'row', gap: 10, overflow: 'hidden',
                      width: accountIconsAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [
                          Math.min(3, installedMine.length) * 38 +
                            (Math.min(3, installedMine.length) - 1) * 10,
                          0,
                        ],
                      }),
                      opacity: accountIconsAnim.interpolate({
                        inputRange: [0, 1], outputRange: [1, 0],
                      }),
                      marginRight: accountIconsAnim.interpolate({
                        inputRange: [0, 1], outputRange: [0, -10],
                      }),
                    }}
                  >
                    {installedMine.slice(0, 3).map((a) => (
                      <AppIcon key={a.id} app={a} size={38} />
                    ))}
                  </Animated.View>
                ) : null}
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
                            onPress={() => openDetail(a.id)}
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

          </>
        )}
        </SlideIn>
      </ScrollView>

      <View
        style={styles.bottomNav}
        onLayout={(e) => setNavWidth(e.nativeEvent.layout.width)}
      >
        {navWidth > 0 ? (
          <Animated.View
            style={[styles.navPill, { transform: [{ translateX: pillLeft }] }]}
          />
        ) : null}
        {(
          [
            ['home', 'Início'],
            ['account', 'Conta'],
          ] as [Tab, string][]
        ).map(([key, label]) => {
          const active = tab === key;
          const color = active ? C.green : C.mut;
          return (
            <Pressable
              key={key}
              style={styles.navItem}
              onPress={() => setTab(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={label}
            >
              <View style={styles.navIconWrap}>
                {key === 'home'
                  ? <HomeIcon color={color} filled={active} />
                  : <PersonIcon color={color} filled={active} />}
                {/* Bolinha-guia: versão nova da i3-Store espera no
                    card da tela inicial. */}
                {key === 'home' && hasStoreUpdate && tab !== 'home' ? (
                  <View style={styles.navDot}>
                    <UpdateDot size={12} />
                  </View>
                ) : null}
              </View>
              <Text style={[styles.navLabel, active && styles.navLabelOn]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {selected ? (
        <Animated.View
          pointerEvents={detailClosing ? 'none' : 'auto'}
          style={[
            styles.detailOverlay,
            {
              transform: [{
                translateX: detailAnim.interpolate({
                  inputRange: [0, 1], outputRange: [SCREEN_W, 0],
                }),
              }],
            },
          ]}
        >
          <DetailScreen
            app={selected}
            installed={installed[selected.id]}
            user={user}
            onBack={closeDetail}
            onAction={(a) => void onAction(a)}
            onRequireLogin={() => requireLogin()}
            onSearchChip={(term) => {
              setQuery(term);
              setTab('home');
              closeDetail();
            }}
            registerBack={(fn) => { detailBackRef.current = fn; }}
            catalogApps={apps}
            installedMap={installed}
            onOpenApp={(a) => openDetail(a.id)}
          />
        </Animated.View>
      ) : null}

      {settingsMounted && settingsPage ? (
        <Animated.View
          pointerEvents={settingsClosing ? 'none' : 'auto'}
          style={[
            styles.settingsOverlay,
            {
              transform: [{
                translateX: settingsAnim.interpolate({
                  inputRange: [0, 1], outputRange: [SCREEN_W, 0],
                }),
              }],
            },
          ]}
        >
          <AppBackground />
          <SlideIn
            key={settingsPage}
            direction={settingsDirection}
            style={{ flex: 1 }}
          >
          {settingsPage === 'settings' ? (
            <SettingsScreen
              onBack={closeSettings}
              onOpenPersonalization={() => setSettingsPage('personalization')}
              onOpenAppInfo={() => setSettingsPage('appinfo')}
              installedVersion={storeInstalledVersion}
            />
          ) : settingsPage === 'appinfo' ? (
            <AppInfoScreen
              onBack={() => setSettingsPage('settings')}
              installedVersion={storeInstalledVersion}
              hasUpdate={hasStoreUpdate}
              catalogKnown={catalogKnown}
            />
          ) : (
            <PersonalizationScreen
              onBack={() => setSettingsPage('settings')}
            />
          )}
          </SlideIn>
        </Animated.View>
      ) : null}

      {/* Animação do tema sobre o conteúdo, sem bloquear o toque. */}
      <SeasonalFX />

      {/* Primeiro acesso: avisos de versão nova + permissão, uma vez só. */}
      {notifCard ? (
        <Animated.View style={[styles.notifBackdrop, { opacity: notifAnim }]}>
          <Animated.View
            style={{
              transform: [
                {
                  translateY: notifAnim.interpolate({
                    inputRange: [0, 1], outputRange: [22, 0],
                  }),
                },
                {
                  scale: notifAnim.interpolate({
                    inputRange: [0, 1], outputRange: [0.95, 1],
                  }),
                },
              ],
            }}
          >
            <View style={styles.notifCard}>
              <View style={styles.notifBellWrap}>
                <BellIcon color={C.green} dotColor={C.gold} />
              </View>
              <Text style={styles.notifTitle}>Avisos de versão nova</Text>
              <Text style={styles.notifTxt}>
                Quando um aplicativo instalado tiver versão nova, a i3-Store
                avisa por notificação e mostra o card de atualização aqui na
                tela inicial.
              </Text>
              <Text style={styles.notifOnce}>
                Isso aparece só neste primeiro acesso.
              </Text>
              <PressScale
                style={[styles.btnMain, { marginTop: 18 }]}
                onPress={() => void answerNotifCard(true)}
              >
                <Text style={styles.btnMainTxt}>Pode avisar</Text>
              </PressScale>
              <Pressable
                onPress={() => void answerNotifCard(false)}
                style={{ marginTop: 14 }}
                accessibilityLabel="Agora não"
              >
                <Text style={styles.cancelTxt}>Agora não</Text>
              </Pressable>
            </View>
          </Animated.View>
        </Animated.View>
      ) : null}

      {/* Diálogos estilizados (confirmações e avisos) */}
      <DialogHost />

      {renderSheets()}
    </View>
  );
}

function makeStyles(C: Palette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: C.cream },
    content: { paddingHorizontal: 18, paddingTop: 52, paddingBottom: 28 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    navDot: { position: 'absolute', top: -3, right: -13, zIndex: 1 },
    storeName: { fontSize: 30, fontWeight: '800', color: C.ink },
    storeSub: { fontSize: 14, color: C.mut },
    searchBar: {
      flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.white,
      borderWidth: 1, borderColor: C.lineL, borderRadius: 28, height: 56,
      paddingHorizontal: 18, marginTop: 18, marginBottom: 6,
    },
    searchInput: { flex: 1, fontSize: 16.5, color: C.ink, paddingVertical: 0 },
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
    accountTools: {
      flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
      marginTop: -4, marginRight: -6,
    },
    accountHeadRow: { flexDirection: 'row', alignItems: 'center' },
    rowName: { fontSize: 18, fontWeight: '700', color: C.ink },
    rowSub: { fontSize: 14, color: C.mut, marginTop: 2, lineHeight: 19 },
    emptyTxt: { color: C.mut, fontSize: 15.5, textAlign: 'center', marginTop: 34, lineHeight: 22 },
    detailOverlay: {
      position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: C.cream, elevation: 6,
    },
    settingsOverlay: {
      position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: C.cream, elevation: 7,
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
      backgroundColor: C.softCircle, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3,
    },
    soonBadgeTxt: { color: C.mut, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.4 },
    betaBadge: {
      backgroundColor: C.lgold, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3,
    },
    betaBadgeTxt: { color: C.gold, fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
    soonName: { fontSize: 16.5, fontWeight: '700', color: C.ink, marginTop: 12 },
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
      height: 14, borderRadius: 7, backgroundColor: C.lineL,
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
    btnDisabled: { backgroundColor: C.lineL },
    btnMainTxt: { fontSize: 16, fontWeight: '700', color: C.onAccent },
    updateLink: { color: C.green, fontWeight: '700', fontSize: 15, textAlign: 'center' },
    whatsHeading: {
      fontSize: 15, fontWeight: '800', color: C.green, marginTop: 14, marginBottom: 4,
    },
    whatsRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
    whatsDot: {
      width: 7, height: 7, borderRadius: 4, backgroundColor: C.gold, marginTop: 7,
    },
    whatsTxt: { flex: 1, fontSize: 14.5, color: C.ink, lineHeight: 20 },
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
      flexDirection: 'row', backgroundColor: C.white, borderTopWidth: 1,
      borderTopColor: C.lineL, paddingTop: 8, paddingBottom: 18,
    },
    navPill: {
      position: 'absolute', top: 6, left: 0, width: 68, height: 34,
      borderRadius: 17, backgroundColor: C.greenSoft,
    },
    navItem: { flex: 1, alignItems: 'center', gap: 3 },
    navIconWrap: { height: 30, alignItems: 'center', justifyContent: 'center', position: 'relative' },
    navLabel: { fontSize: 13, color: C.mut },
    navLabelOn: { color: C.green, fontWeight: '700' },
    loginTitle: { fontSize: 21, fontWeight: '800', color: C.ink, marginTop: 14 },
    loginTxt: { color: C.mut, fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 8 },
    googleBtn: {
      marginTop: 18, height: 52, borderRadius: 26, backgroundColor: C.green,
      alignItems: 'center', justifyContent: 'center',
    },
    googleBtnTxt: { color: C.onAccent, fontWeight: '700', fontSize: 16.5 },
    cancelTxt: { color: C.mut, fontWeight: '600', fontSize: 15.5, textAlign: 'center' },
    notifBackdrop: {
      position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(10,14,12,0.52)', alignItems: 'center',
      justifyContent: 'center', paddingHorizontal: 22, elevation: 9,
    },
    notifCard: {
      backgroundColor: C.white, borderRadius: 28, padding: 24,
      alignItems: 'stretch',
    },
    notifBellWrap: {
      width: 76, height: 76, borderRadius: 38, backgroundColor: C.greenSoft,
      alignItems: 'center', justifyContent: 'center', alignSelf: 'center',
    },
    notifTitle: {
      fontSize: 23, fontWeight: '800', color: C.ink, textAlign: 'center',
      marginTop: 16,
    },
    notifTxt: {
      color: C.mut, fontSize: 15.5, lineHeight: 22, textAlign: 'center',
      marginTop: 10,
    },
    notifOnce: {
      color: C.green, fontWeight: '700', fontSize: 15, textAlign: 'center',
      marginTop: 8,
    },
  });
}
