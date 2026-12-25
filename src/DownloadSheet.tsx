// Fluxo de download/instalação (prévia 3, claro): progresso REAL %/MB do
// arquivo baixado dentro da i3-Store, cancelar, e instalação pelo
// instalador do Android (que sempre pede a confirmação do usuário).
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { apkDownloadUrl } from './api';
import { AppIcon, PressScale, Sheet, isReducedMotion } from './components';
import { idToken } from './firebase';
import { C } from './theme';
import type { CatalogApp } from './types';
import { fmtMB } from './utils';

type Stage = 'downloading' | 'ready' | 'installing' | 'error' | 'cancelled';

export function DownloadSheet({
  app, onClose, onDone,
}: {
  app: CatalogApp | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [stage, setStage] = useState<Stage>('downloading');
  const [written, setWritten] = useState(0);
  const [total, setTotal] = useState<number | null>(null);
  const [error, setError] = useState('');
  const taskRef = useRef<FileSystem.DownloadResumable | null>(null);
  const fileUriRef = useRef<string | null>(null);
  const cancelledRef = useRef(false);
  const lastShownRef = useRef(-1);
  // Barra suave entre os valores REAIS de bytes (nunca inventa progresso).
  const barAnim = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    if (!app) return;
    cancelledRef.current = false;
    lastShownRef.current = -1;
    setStage('downloading');
    setWritten(0);
    setTotal(app.sizeBytes);
    setError('');
    void start(app);
    return () => {
      cancelledRef.current = true;
      taskRef.current?.cancelAsync().catch(() => {});
      taskRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app?.id]);

  async function start(target: CatalogApp) {
    const url = apkDownloadUrl(target);
    if (!url || !FileSystem.cacheDirectory) {
      setError('Este aplicativo ainda não tem arquivo para baixar.');
      setStage('error');
      return;
    }
    const token = await idToken();
    if (!token) {
      setError('Entre com sua conta Google para baixar.');
      setStage('error');
      return;
    }
    const fileUri = `${FileSystem.cacheDirectory}${target.apkName || `${target.id}.apk`}`;
    fileUriRef.current = fileUri;
    try {
      await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
      const task = FileSystem.createDownloadResumable(
        url,
        fileUri,
        { headers: { Authorization: `Bearer ${token}` } },
        ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
          if (cancelledRef.current) return;
          const tot =
            totalBytesExpectedToWrite > 0 ? totalBytesExpectedToWrite : target.sizeBytes;
          if (
            totalBytesWritten - lastShownRef.current >= 64 * 1024 ||
            (tot !== null && totalBytesWritten >= tot)
          ) {
            lastShownRef.current = totalBytesWritten;
            setWritten(totalBytesWritten);
            setTotal(tot);
          }
        },
      );
      taskRef.current = task;
      const result = await task.downloadAsync();
      taskRef.current = null;
      if (cancelledRef.current) return;
      if (!result) throw new Error('cancelled');
      if (result.status !== 200) throw new Error(`http-${result.status}`);
      const info = await FileSystem.getInfoAsync(fileUri);
      const size = info.exists && 'size' in info ? info.size : 0;
      if (!size || size < 100 * 1024) throw new Error('incomplete');
      if (target.sizeBytes && size !== target.sizeBytes) throw new Error('incomplete');
      setWritten(size);
      setTotal(size);
      setStage('ready');
    } catch (e: any) {
      taskRef.current = null;
      await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
      if (cancelledRef.current) return;
      const code = String(e?.message ?? '');
      setError(
        code.includes('401') || code.includes('403')
          ? 'Sua sessão expirou. Entre de novo e tente outra vez.'
          : 'O download não terminou. Confira a internet e tente de novo.',
      );
      setStage('error');
    }
  }

  async function cancel() {
    cancelledRef.current = true;
    try {
      await taskRef.current?.cancelAsync();
    } catch {}
    taskRef.current = null;
    if (fileUriRef.current) {
      await FileSystem.deleteAsync(fileUriRef.current, { idempotent: true }).catch(() => {});
    }
    setStage('cancelled');
  }

  async function install() {
    const fileUri = fileUriRef.current;
    if (!fileUri) return;
    setStage('installing');
    setError('');
    try {
      const contentUri = await FileSystem.getContentUriAsync(fileUri);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        type: 'application/vnd.android.package-archive',
        flags: 1 | 268435456, // GRANT_READ_URI_PERMISSION | ACTIVITY_NEW_TASK
      });
      // O Android mostra a confirmação; ao voltar, a loja relê o instalado.
      onDone();
      onClose();
    } catch {
      setError(
        'O Android não abriu o instalador. Na primeira vez ele pede permissão para a i3-Store instalar aplicativos — permita abaixo e toque em Instalar de novo.',
      );
      setStage('ready');
    }
  }

  async function openInstallPermission() {
    try {
      await IntentLauncher.startActivityAsync(
        IntentLauncher.ActivityAction.MANAGE_UNKNOWN_APP_SOURCES,
        { data: 'package:com.gabriel.i3store' },
      );
    } catch {}
  }

  const pct = total && total > 0 ? Math.min(100, Math.floor((written / total) * 100)) : null;
  useEffect(() => {
    Animated.timing(barAnim, {
      toValue: pct ?? 0,
      duration: isReducedMotion() ? 0 : 220,
      useNativeDriver: false,
    }).start();
  }, [pct, barAnim]);

  if (!app) return null;

  return (
    <Sheet visible onClose={stage === 'downloading' ? () => void cancel().then(onClose) : onClose} title="Baixar aplicativo">
      <View style={styles.head}>
        <AppIcon app={app} size={72} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{app.name}</Text>
          <Text style={styles.sub}>
            {stage === 'ready' || stage === 'installing'
              ? 'Download concluído, pronto para instalar'
              : 'Baixando dentro da i3-Store…'}
          </Text>
          <Text style={styles.sub2}>
            Versão {app.version ?? '—'}
            {app.sizeBytes ? ` · ${fmtMB(app.sizeBytes)}` : ''} · Gabriel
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
            onPress={stage === 'downloading' ? () => void cancel() : onClose}
          >
            <Text style={styles.btnOutlineTxt}>
              {stage === 'downloading' ? 'Cancelar' : 'Fechar'}
            </Text>
          </PressScale>
        </View>
        <View style={{ flex: 1 }}>
          <PressScale
            style={[styles.btnMain, stage !== 'ready' && styles.btnDisabled]}
            onPress={() => void install()}
            disabled={stage !== 'ready'}
          >
            {stage === 'installing' ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.btnMainTxt}>Instalar</Text>
            )}
          </PressScale>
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

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: 16, alignItems: 'center', marginBottom: 18 },
  name: { fontSize: 22, fontWeight: '700', color: C.ink },
  sub: { fontSize: 15, color: C.green, fontWeight: '600', marginTop: 2 },
  sub2: { fontSize: 14, color: C.mut, marginTop: 2 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  progressLabel: { fontSize: 15, color: C.ink, fontWeight: '600' },
  pct: { fontSize: 26, fontWeight: '800', color: C.green },
  barTrack: { height: 14, borderRadius: 7, backgroundColor: '#e8e6dc', overflow: 'hidden', marginTop: 8 },
  barFill: { height: '100%', borderRadius: 7, backgroundColor: C.green },
  hint: { fontSize: 13.5, color: C.mut, marginTop: 10 },
  error: { fontSize: 14.5, color: C.danger, marginTop: 12, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 20 },
  btnOutline: {
    height: 50, borderRadius: 25, borderWidth: 1.5, borderColor: C.mut,
    alignItems: 'center', justifyContent: 'center',
  },
  btnOutlineTxt: { fontSize: 16, fontWeight: '600', color: C.ink },
  btnMain: {
    height: 50, borderRadius: 25, backgroundColor: C.green,
    alignItems: 'center', justifyContent: 'center',
  },
  btnDisabled: { backgroundColor: '#cdcdc6' },
  btnMainTxt: { fontSize: 16, fontWeight: '700', color: '#fff' },
  link: { color: C.green, fontWeight: '700', fontSize: 15, textAlign: 'center' },
  foot: { fontSize: 13, color: C.mut, marginTop: 16, lineHeight: 18 },
});
