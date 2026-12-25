// Folha de download/instalação da página do aplicativo: usa o estado
// compartilhado de src/downloads.ts (o mesmo do card da tela inicial),
// progresso REAL %/MB, cancelar e instalação pelo instalador do Android.
// Fechar a folha não cancela: o download continua e o card da tela
// inicial mostra o mesmo progresso. Ao fechar, a folha desliza para
// baixo animada (o aplicativo fica retido durante a saída, senão o
// pai desmontava tudo na hora e o fechar era um corte seco).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppIcon, PressScale, Sheet, isReducedMotion } from './components';
import {
  cancelDownload, installDownload, openInstallPermission, startDownload, useDownloads,
} from './downloads';
import { useTheme, type Palette } from './theme';
import type { CatalogApp } from './types';
import { fmtMB } from './utils';

export function DownloadSheet({
  app, onClose, onDone,
}: {
  app: CatalogApp | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { C } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);
  const downloads = useDownloads();
  // Retém o último aplicativo para a folha sair deslizando com o
  // conteúdo ainda visível quando o pai fecha (app vira null).
  const lastAppRef = useRef<CatalogApp | null>(null);
  if (app) lastAppRef.current = app;
  const shownApp = app ?? lastAppRef.current;
  const state = shownApp ? downloads[shownApp.id] : undefined;
  const stage = state?.stage ?? 'downloading';
  const written = state?.written ?? 0;
  const total = state?.total ?? shownApp?.sizeBytes ?? null;
  const error = state?.error ?? '';
  // Barra suave entre os valores REAIS de bytes (nunca inventa progresso).
  const barAnim = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    if (app) void startDownload(app);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app?.id]);

  const pct = total && total > 0 ? Math.min(100, Math.floor((written / total) * 100)) : null;
  useEffect(() => {
    Animated.timing(barAnim, {
      toValue: pct ?? 0,
      duration: isReducedMotion() ? 0 : 220,
      useNativeDriver: false,
    }).start();
  }, [pct, barAnim]);

  if (!shownApp) return null;

  async function install() {
    const ok = await installDownload(shownApp as CatalogApp);
    if (ok) {
      onDone();
      onClose();
    }
  }

  return (
    <Sheet visible={!!app} onClose={onClose} title="Baixar aplicativo">
      <View style={styles.head}>
        <AppIcon app={shownApp} size={72} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{shownApp.name}</Text>
          <Text style={styles.sub}>
            {stage === 'ready' || stage === 'installing'
              ? 'Download concluído, pronto para instalar'
              : stage === 'cancelled'
                ? 'Download cancelado'
                : stage === 'error'
                  ? 'O download não terminou'
                  : 'Baixando dentro da i3-Store…'}
          </Text>
          <Text style={styles.sub2}>
            Versão {shownApp.version ?? '—'}
            {shownApp.sizeBytes ? ` · ${fmtMB(shownApp.sizeBytes)}` : ''} · Gabriel
          </Text>
        </View>
      </View>

      {stage === 'downloading' || stage === 'ready' || stage === 'installing' ? (
        <>
          <View style={styles.progressRow}>
            <Text style={styles.progressLabel}>
              {fmtMB(written)} de {fmtMB(total)}
            </Text>
            <Text style={styles.pct}>{pct !== null ? `${pct}%` : '…'}</Text>
          </View>
          <View style={styles.barTrack}>
            <Animated.View
              style={[
                styles.barFill,
                {
                  width: barAnim.interpolate({
                    inputRange: [0, 100],
                    outputRange: ['0%', '100%'],
                  }),
                },
              ]}
            />
          </View>
          <Text style={styles.hint}>O progresso segue o download real, sem número inventado.</Text>
        </>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {stage === 'cancelled' ? <Text style={styles.hint}>Download cancelado. Nada foi instalado.</Text> : null}

      <View style={styles.actions}>
        <View style={{ flex: 1 }}>
          <PressScale
            style={styles.btnOutline}
            onPress={stage === 'downloading' ? () => void cancelDownload(shownApp.id) : onClose}
          >
            <Text style={styles.btnOutlineTxt}>
              {stage === 'downloading' ? 'Cancelar' : 'Fechar'}
            </Text>
          </PressScale>
        </View>
        <View style={{ flex: 1 }}>
          {stage === 'error' || stage === 'cancelled' ? (
            <PressScale style={styles.btnMain} onPress={() => void startDownload(shownApp)}>
              <Text style={styles.btnMainTxt}>Tentar de novo</Text>
            </PressScale>
          ) : (
            <PressScale
              style={[styles.btnMain, stage !== 'ready' && styles.btnDisabled]}
              onPress={() => void install()}
              disabled={stage !== 'ready'}
            >
              {stage === 'installing' ? (
                <ActivityIndicator color={C.onAccent} />
              ) : (
                <Text style={[styles.btnMainTxt, stage !== 'ready' && { color: C.mut }]}>Instalar</Text>
              )}
            </PressScale>
          )}
        </View>
      </View>

      {error && stage === 'ready' ? (
        <Pressable onPress={() => void openInstallPermission()} style={{ marginTop: 14 }}>
          <Text style={styles.link}>Permitir a i3-Store instalar aplicativos</Text>
        </Pressable>
      ) : null}

      <Text style={styles.foot}>
        Um download contado por conta Google, igual ao site. O Android pede sua confirmação —
        nenhum aplicativo instala em silêncio.
      </Text>
    </Sheet>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
  head: { flexDirection: 'row', gap: 16, alignItems: 'center', marginBottom: 18 },
  name: { fontSize: 22, fontWeight: '700', color: C.ink },
  sub: { fontSize: 15, color: C.green, fontWeight: '600', marginTop: 2 },
  sub2: { fontSize: 14, color: C.mut, marginTop: 2 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  progressLabel: { fontSize: 15, color: C.ink, fontWeight: '600' },
  pct: { fontSize: 26, fontWeight: '800', color: C.green },
  barTrack: { height: 14, borderRadius: 7, backgroundColor: C.softCircle, overflow: 'hidden', marginTop: 8 },
  barFill: { height: '100%', borderRadius: 7, backgroundColor: C.green },
  hint: { fontSize: 13.5, color: C.mut, marginTop: 10 },
  error: { fontSize: 14.5, color: C.danger, marginTop: 12, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 20 },
  btnOutline: {
    height: 50, borderRadius: 25, borderWidth: 1.5, borderColor: C.lineL,
    backgroundColor: C.white,
    alignItems: 'center', justifyContent: 'center',
  },
  btnOutlineTxt: { fontSize: 16, fontWeight: '600', color: C.ink },
  btnMain: {
    height: 50, borderRadius: 25, backgroundColor: C.green,
    alignItems: 'center', justifyContent: 'center',
  },
  btnDisabled: { backgroundColor: C.softCircle },
  btnMainTxt: { fontSize: 16, fontWeight: '700', color: C.onAccent },
  link: { color: C.green, fontWeight: '700', fontSize: 15, textAlign: 'center' },
  foot: { fontSize: 13, color: C.mut, marginTop: 16, lineHeight: 18 },
});
