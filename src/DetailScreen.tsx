// Página do aplicativo (escura, estilo Play Store — prévia 2).
import React, { useCallback, useEffect, useState } from 'react';
import {
  Image, Pressable, ScrollView, Share, StyleSheet, Text, View,
} from 'react-native';
import { STORE_BASE, loadStats } from './api';
import { ActionButton, AppIcon, Expandable } from './components';
import type { CloudUser } from './firebase';
import { Gallery } from './Gallery';
import { actionFor } from './installed';
import { metaOf } from './meta';
import { Reviews } from './Reviews';
import { C } from './theme';
import type { AppStats, CatalogApp, InstalledInfo } from './types';
import { fmtDate, fmtMB } from './utils';

export function DetailScreen({
  app, installed, user, onBack, onAction, onRequireLogin,
}: {
  app: CatalogApp;
  installed: InstalledInfo | undefined;
  user: CloudUser | null;
  onBack: () => void;
  onAction: (app: CatalogApp) => void;
  onRequireLogin: () => void;
}) {
  const meta = metaOf(app.id);
  const [stats, setStats] = useState<AppStats | null>(null);
  const [statsError, setStatsError] = useState(false);
  const [gallery, setGallery] = useState<number | null>(null);
  const action = actionFor(app, installed);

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

  const infoRows: [string, string][] = [
    ['Versão', app.version ?? '—'],
    ['Atualizado em', fmtDate(app.releasedAt)],
    ['Tamanho do download', fmtMB(app.sizeBytes)],
    ['Categoria', app.category],
    ['Desenvolvedor', 'Gabriel'],
    ['Pacote', app.packageName ?? '—'],
    ['Código e versões', app.repo ? `github.com/${app.repo}` : '—'],
    ['Preço', 'Grátis'],
  ];

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topRow}>
          <Pressable onPress={onBack} hitSlop={12} accessibilityLabel="Voltar">
            <Text style={styles.topIcon}>←</Text>
          </Pressable>
          <Pressable onPress={() => void share()} hitSlop={12} accessibilityLabel="Compartilhar">
            <Text style={styles.topIcon}>↗</Text>
          </Pressable>
        </View>

        <Text style={styles.dev}>Gabriel</Text>
        <View style={styles.head}>
          <AppIcon app={app} size={96} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{app.name}</Text>
            <Text style={styles.sub}>{app.category}</Text>
            <Text style={styles.sub}>Grátis · login com Google</Text>
            {app.soon ? <Text style={[styles.sub, { color: C.gold, fontWeight: '700' }]}>Em breve</Text> : null}
          </View>
        </View>

        {/* Estatísticas reais do servidor */}
        <View style={styles.statsRow}>
          <View style={styles.stat}>
            {stats && stats.ratingCount > 0 ? (
              <>
                <Text style={styles.statValue}>{stats.ratingAvg.toFixed(1).replace('.', ',')} ★</Text>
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
          <Text style={styles.warn}>
            Não consegui carregar as estatísticas agora (sem conexão?). Toque para tentar de novo.
          </Text>
        ) : null}
        {statsError ? (
          <Pressable onPress={() => void reload()} hitSlop={8}>
            <Text style={styles.retry}>Tentar de novo</Text>
          </Pressable>
        ) : null}

        <View style={{ marginTop: 18 }}>
          <ActionButton action={action} onPress={() => onAction(app)} dark full />
        </View>
        <Text style={styles.installedLine}>
          {app.soon
            ? 'Este aplicativo ainda está em preparação.'
            : !app.available
              ? 'Versão ainda não publicada ou catálogo desatualizado.'
              : installed?.installed
                ? action === 'update'
                  ? `Instalado · versão ${installed.versionName ?? '—'} — há uma nova esperando`
                  : `Instalado neste celular · versão ${installed.versionName ?? '—'}`
                : `Não instalado · ${fmtMB(app.sizeBytes)} para baixar`}
        </Text>

        {meta.screenshots.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 12, paddingVertical: 18 }}
          >
            {meta.screenshots.map((src, i) => (
              <Pressable key={i} onPress={() => setGallery(i)}>
                <Image source={src} style={styles.shot} resizeMode="cover" />
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <Expandable title="Sobre este aplicativo" dark defaultOpen>
          <Text style={styles.body}>{meta.about}</Text>
          {meta.tagline ? <Text style={[styles.body, { marginTop: 8 }]}>{meta.tagline}</Text> : null}
        </Expandable>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Novidades</Text>
          {app.version ? (
            <>
              <Text style={styles.newsVersion}>
                Versão {app.version}
                {app.releasedAt ? ` · ${fmtDate(app.releasedAt)}` : ''}
              </Text>
              <Text style={styles.body}>
                {app.releaseNotes?.trim() ||
                  'Sem notas de lançamento registradas para esta versão.'}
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

        <Expandable title="Segurança dos dados" dark>
          <Text style={styles.body}>{meta.safety}</Text>
        </Expandable>

        <Expandable title="Informações do aplicativo" dark>
          {infoRows.map(([k, v]) => (
            <View key={k} style={styles.infoRow}>
              <Text style={styles.infoKey}>{k}</Text>
              <Text style={styles.infoValue}>{v}</Text>
            </View>
          ))}
        </Expandable>

        <View style={{ marginTop: 22 }}>
          <Reviews
            app={app}
            stats={stats}
            user={user}
            onRequireLogin={onRequireLogin}
            reload={reload}
          />
        </View>
      </ScrollView>

      <Gallery images={meta.screenshots} index={gallery} onClose={() => setGallery(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.dark },
  content: { paddingHorizontal: 20, paddingTop: 48, paddingBottom: 48 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topIcon: { color: '#fff', fontSize: 26, fontWeight: '700', padding: 4 },
  dev: { color: C.mint, fontWeight: '600', fontSize: 15, marginTop: 14 },
  head: { flexDirection: 'row', gap: 18, marginTop: 12, alignItems: 'center' },
  name: { color: '#fff', fontSize: 30, fontWeight: '800' },
  sub: { color: C.mutD, fontSize: 14.5, marginTop: 3 },
  statsRow: {
    flexDirection: 'row', alignItems: 'center', marginTop: 24,
    borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.lineD, paddingVertical: 14,
  },
  stat: { flex: 1, alignItems: 'center', gap: 3 },
  statDivider: { width: 1, height: 40, backgroundColor: C.lineD },
  statValue: { color: '#fff', fontSize: 17, fontWeight: '700' },
  statLabel: { color: C.mutD, fontSize: 11.5, textAlign: 'center' },
  classBadge: {
    backgroundColor: C.green, borderRadius: 6, width: 28, height: 28,
    alignItems: 'center', justifyContent: 'center',
  },
  classTxt: { color: '#fff', fontWeight: '800', fontSize: 16 },
  warn: { color: C.gold, fontSize: 13.5, marginTop: 12 },
  retry: { color: C.mint, fontWeight: '700', fontSize: 14, marginTop: 6 },
  installedLine: { color: C.mintSoft, fontSize: 14, textAlign: 'center', marginTop: 12 },
  shot: { width: 150, height: 300, borderRadius: 16, backgroundColor: C.surf },
  body: { color: '#d7d7d4', fontSize: 15.5, lineHeight: 22 },
  section: { paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: C.lineD },
  sectionTitle: { fontSize: 19, fontWeight: '700', color: '#fff', marginBottom: 10 },
  newsVersion: { color: C.mint, fontWeight: '700', fontSize: 15, marginBottom: 6 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 6 },
  infoKey: { color: C.mutD, fontSize: 14.5 },
  infoValue: { color: '#fff', fontSize: 14.5, fontWeight: '600', textAlign: 'right', flexShrink: 1 },
});
