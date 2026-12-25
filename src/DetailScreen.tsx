// Página do aplicativo CLARA, estilo loja (prévia v2 aprovada, telas 4-6):
// voltar no topo (sem compartilhar no topo — ele fica no botão ao lado do
// principal), estatísticas reais, Avaliação do app, Suporte para apps,
// Sobre este app abrindo Detalhes, capturas, Notas e avaliações,
// Segurança dos dados e Novidades. Detalhes desliza por cima e volta
// para a mesma rolagem.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated, Dimensions, Image, Linking, Pressable, ScrollView, Share,
  StyleSheet, Text, View,
} from 'react-native';
import { STORE_BASE, loadStats } from './api';
import {
  ActionButton, AppIcon, CircleArrow, Expandable, PressScale, Stars,
  isReducedMotion,
} from './components';
import type { CloudUser } from './firebase';
import { Gallery } from './Gallery';
import { actionFor } from './installed';
import { metaOf } from './meta';
import { Reviews } from './Reviews';
import { C } from './theme';
import type { ActionKind, AppStats, CatalogApp, InstalledInfo } from './types';
import { fmtDate, fmtMB, parseReleaseNotes, releaseSummary } from './utils';

const { width: SCREEN_W } = Dimensions.get('window');
const SHOT_W = 150;
const SHOT_GAP = 12;

const ACTION_TITLE: Record<ActionKind, string> = {
  get: 'Obter',
  update: 'Atualizar',
  open: 'Abrir',
  soon: 'Em breve',
  unavailable: 'Indisponível',
};

export function DetailScreen({
  app, installed, user, onBack, onAction, onRequireLogin, onSearchChip,
  registerBack,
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
}) {
  const meta = metaOf(app.id);
  const [stats, setStats] = useState<AppStats | null>(null);
  const [statsError, setStatsError] = useState(false);
  const [gallery, setGallery] = useState<number | null>(null);
  const [formRequest, setFormRequest] = useState<{ stars: number | null; nonce: number } | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const action = actionFor(app, installed);
  const mine = stats?.reviews.find((r) => r.mine) ?? null;

  // Entrada da página: deslize leve + fade, sem troca brusca de cor.
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, {
      toValue: 1,
      duration: isReducedMotion() ? 0 : 280,
      useNativeDriver: true,
    }).start();
  }, [enter]);

  // Detalhes: deslize lateral por cima (a página continua montada atrás,
  // então a rolagem é a mesma ao voltar).
  const detailsX = useRef(new Animated.Value(SCREEN_W)).current;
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

  // Voltar do Android fecha Detalhes antes da página (galeria/filtros/
  // resenha são Modals e já fecham só a camada deles).
  useEffect(() => {
    registerBack?.(() => {
      if (detailsOpenRef.current) { closeDetails(); return true; }
      return false;
    });
    return () => registerBack?.(null);
  }, [registerBack, closeDetails]);

  const reload = useCallback(async () => {
    try {
      setStats(await loadStats(app.id));
      setStatsError(false);
    } catch {
      setStatsError(true);
    }
  }, [app.id, user?.uid]);

  useEffect(() => {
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
  const summary = releaseSummary(app.releaseNotes);
  // Resumo visível fechado: as duas primeiras frases reais do texto.
  const safetyPreview = meta.safety.split('. ').slice(0, 2).join('. ') +
    (meta.safety.includes('. ') ? '.' : '');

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

  return (
    <Animated.View
      style={[
        styles.root,
        {
          opacity: enter,
          transform: [{
            translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }),
          }],
        },
      ]}
    >
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Só voltar no topo — sem seta de compartilhar aqui. */}
        <View style={styles.topRow}>
          <Pressable onPress={onBack} hitSlop={12} accessibilityLabel="Voltar">
            <Text style={styles.topIcon}>←</Text>
          </Pressable>
        </View>

        <View style={styles.head}>
          <AppIcon app={app} size={88} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{app.name}</Text>
            <Text style={styles.dev}>Gabriel</Text>
            <Text style={styles.sub}>
              {app.category} · Grátis{app.soon ? ' · Em breve' : ''}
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
            <Text style={styles.sectionSub}>Dê sua opinião</Text>
            <View style={{ marginTop: 14 }}>
              <Stars
                value={mine?.stars ?? 0}
                size={36}
                spread
                onPick={(n) => setFormRequest({ stars: n, nonce: Date.now() })}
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

        <Expandable title="Suporte para apps">
          <Text style={styles.body}>
            Desenvolvedor: Gabriel. Para falar sobre este aplicativo, use as
            avaliações e os comentários desta página — é por lá que o
            desenvolvedor responde.
          </Text>
          <Text style={[styles.body, { marginTop: 10 }]}>
            Versão atual: {app.version ?? 'ainda não publicada'}
            {app.releasedAt ? ` · atualizado em ${fmtDate(app.releasedAt)}` : ''}.
          </Text>
          {app.repo ? (
            <Pressable
              onPress={() => void Linking.openURL(`https://github.com/${app.repo}`).catch(() => {})}
              hitSlop={6}
              style={{ marginTop: 10 }}
            >
              <Text style={styles.reviewLink}>Código e versões: github.com/{app.repo}</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => void Linking.openURL(`${STORE_BASE}/`).catch(() => {})}
            hitSlop={6}
            style={{ marginTop: 10 }}
          >
            <Text style={styles.reviewLink}>Loja no site: {STORE_BASE.replace('https://', '')}</Text>
          </Pressable>
        </Expandable>

        <View style={[styles.section, { borderBottomWidth: 0, paddingBottom: 2 }]}>
          <Pressable
            style={styles.sectionHead}
            onPress={openDetails}
            accessibilityRole="button"
            accessibilityLabel="Sobre este app — ver detalhes"
          >
            <Text style={styles.sectionTitle}>Sobre este app</Text>
            <CircleArrow />
          </Pressable>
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

        {meta.screenshots.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.carousel}
            contentContainerStyle={styles.carouselContent}
            snapToInterval={SHOT_W + SHOT_GAP}
            decelerationRate="fast"
          >
            {meta.screenshots.map((src, i) => (
              <Pressable
                key={i}
                onPress={() => setGallery(i)}
                style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
                accessibilityLabel={`Captura de tela ${i + 1} de ${meta.screenshots.length}`}
              >
                <Image source={src} style={styles.shot} resizeMode="cover" />
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {!app.soon ? (
          <View style={styles.section}>
            <Reviews
              app={app}
              stats={stats}
              user={user}
              onRequireLogin={onRequireLogin}
              reload={reload}
              formRequest={formRequest}
            />
          </View>
        ) : null}

        <Expandable title="Segurança dos dados" preview={safetyPreview}>
          <Text style={styles.body}>{meta.safety}</Text>
        </Expandable>

        <View style={styles.section}>
          <Pressable
            style={styles.sectionHead}
            onPress={openDetails}
            accessibilityRole="button"
            accessibilityLabel="Novidades — ver detalhes"
          >
            <Text style={styles.sectionTitle}>Novidades</Text>
            <CircleArrow />
          </Pressable>
          {app.version ? (
            <>
              <Text style={styles.newsVersion}>
                Versão {app.version}
                {app.releasedAt ? ` · ${fmtDate(app.releasedAt)}` : ''}
              </Text>
              <Text style={styles.body} numberOfLines={3}>
                {summary ?? 'Sem notas de lançamento registradas para esta versão.'}
              </Text>
            </>
          ) : (
            <Text style={styles.body}>
              {app.soon
                ? 'Quando o aplicativo sair, as novidades de cada versão aparecem aqui.'
                : 'As novidades vêm da versão publicada no GitHub e aparecem assim que o catálogo atualizar.'}
            </Text>
          )}
        </View>
      </ScrollView>

      <Gallery images={meta.screenshots} index={gallery} onClose={() => setGallery(null)} />

      {/* Detalhes (claro), deslizando por cima da página */}
      {detailsOpen ? (
        <Animated.View
          style={[styles.detailsRoot, { transform: [{ translateX: detailsX }] }]}
        >
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.detailsHead}>
              <Pressable onPress={closeDetails} hitSlop={12} accessibilityLabel="Voltar">
                <Text style={styles.topIcon}>←</Text>
              </Pressable>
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

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.white },
  content: { paddingHorizontal: 20, paddingTop: 48, paddingBottom: 48 },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  topIcon: { color: C.ink, fontSize: 26, fontWeight: '700', padding: 4 },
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
  classTxt: { color: '#fff', fontWeight: '800', fontSize: 16 },
  warn: { color: '#8a5a00', fontSize: 13.5, marginTop: 12, lineHeight: 18 },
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
  sectionSub: { color: C.mut, fontSize: 15, marginTop: 3 },
  reviewLink: { color: C.green, fontWeight: '700', fontSize: 15.5 },
  tagline: { color: C.ink, fontSize: 16.5, lineHeight: 23, marginTop: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  chip: {
    borderWidth: 1, borderColor: C.lineL, borderRadius: 20,
    paddingHorizontal: 18, paddingVertical: 9, backgroundColor: C.white,
  },
  chipTxt: { fontSize: 14.5, fontWeight: '600', color: C.ink },
  carousel: { marginHorizontal: -20 },
  carouselContent: { gap: SHOT_GAP, paddingHorizontal: 20, paddingVertical: 18 },
  shot: { width: SHOT_W, height: 300, borderRadius: 16, backgroundColor: C.cream },
  body: { color: '#454a45', fontSize: 15.5, lineHeight: 22 },
  newsVersion: { color: C.green, fontWeight: '700', fontSize: 15.5, marginTop: 10, marginBottom: 6 },
  detailsRoot: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: C.white, elevation: 8,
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
