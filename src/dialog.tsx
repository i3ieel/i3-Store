// Diálogo de confirmação/aviso próprio da i3-Store, no lugar do
// Alert cinza padrão do Android: card arredondado no tema
// (claro/escuro/festivo, sempre legível), fundo escurecendo aos
// poucos, entrada e saída suaves (fade + leve escala/subida),
// Cancelar discreto e a ação em destaque (vermelho elegante quando
// é apagar/sair). Voltar do Android e tocar fora = cancelar.
//
// Uso imperativo, de qualquer lugar (inclusive módulos sem React,
// como notifications.ts): monte <DialogHost /> uma vez na raiz e
// chame showConfirm/showInfo. Pedidos em sequência entram em fila,
// um de cada vez. Os textos são os mesmos de antes — só o visual e
// a animação mudaram.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Easing, Modal, Pressable, StyleSheet, Text, View,
} from 'react-native';
import { PressScale, isReducedMotion } from './components';
import { useTheme, type Palette } from './theme';

export type DialogIcon = 'trash' | 'exit' | 'bell' | 'info';

export interface DialogOptions {
  title: string;
  message: string;
  /** Sem cancelLabel, é aviso de um botão só. */
  cancelLabel?: string;
  confirmLabel: string;
  /** Ação destrutiva (apagar/sair): botão em vermelho elegante. */
  destructive?: boolean;
  icon?: DialogIcon;
}

interface DialogRequest {
  options: DialogOptions;
  resolve: (confirmed: boolean) => void;
}

let enqueue: ((req: DialogRequest) => void) | null = null;

/** Confirmação estilizada: true = confirmou, false = cancelou/voltou. */
export function showConfirm(options: DialogOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (!enqueue) { resolve(false); return; }
    enqueue({ options, resolve });
  });
}

/** Aviso estilizado de um botão só (substitui o Alert de erro). */
export function showInfo(
  title: string,
  message: string,
  confirmLabel = 'OK',
): Promise<void> {
  return showConfirm({ title, message, confirmLabel, icon: 'info' }).then(
    () => undefined,
  );
}

/** Lixeira desenhada com Views (sem emoji). */
function TrashIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 30, height: 32, alignItems: 'center' }}>
      <View style={{ width: 12, height: 3.4, borderRadius: 2, backgroundColor: color }} />
      <View style={{ width: 28, height: 3.8, borderRadius: 2, backgroundColor: color, marginTop: 2.4 }} />
      <View
        style={{
          width: 22, height: 21, marginTop: 3, borderWidth: 3, borderColor: color,
          borderTopWidth: 0, borderBottomLeftRadius: 6, borderBottomRightRadius: 6,
          flexDirection: 'row', justifyContent: 'center', gap: 4.5, paddingTop: 3,
        }}
      >
        {[0, 1].map((i) => (
          <View key={i} style={{ width: 3, height: 11, borderRadius: 2, backgroundColor: color }} />
        ))}
      </View>
    </View>
  );
}

/** Sair desenhado: seta saindo da caixa. */
function ExitIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 32, height: 32, justifyContent: 'center' }}>
      <View
        style={{
          position: 'absolute', left: 1, width: 19, height: 28,
          borderWidth: 3.2, borderColor: color, borderRadius: 6,
          borderRightWidth: 0,
        }}
      />
      <View
        style={{
          position: 'absolute', left: 10, width: 17, height: 3.6,
          borderRadius: 2, backgroundColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute', right: 0, width: 11, height: 11,
          borderTopWidth: 3.6, borderRightWidth: 3.6, borderColor: color,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
}

/** Sino desenhado (avisos de versão nova). */
function BellDialogIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 30, height: 34, alignItems: 'center' }}>
      <View
        style={{
          width: 24, height: 24, backgroundColor: color,
          borderTopLeftRadius: 12, borderTopRightRadius: 12,
          borderBottomLeftRadius: 4, borderBottomRightRadius: 4,
        }}
      />
      <View style={{ width: 28, height: 3.8, borderRadius: 2, backgroundColor: color, marginTop: 1.4 }} />
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, marginTop: 3 }} />
    </View>
  );
}

function DialogGlyph({ icon, color }: { icon: DialogIcon; color: string }) {
  if (icon === 'trash') return <TrashIcon color={color} />;
  if (icon === 'exit') return <ExitIcon color={color} />;
  if (icon === 'bell') return <BellDialogIcon color={color} />;
  return (
    <Text style={{ color, fontSize: 30, fontWeight: '800', lineHeight: 34 }}>i</Text>
  );
}

/** rgba a partir de hex #rrggbb (fundo suave do ícone destrutivo). */
function hexToRgba(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export function DialogHost() {
  const { C, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [queue, setQueue] = useState<DialogRequest[]>([]);
  const [closing, setClosing] = useState(false);
  const progress = useState(() => new Animated.Value(0))[0];
  const closingRef = useRef(false);
  const current = queue[0] ?? null;

  useEffect(() => {
    enqueue = (req) => setQueue((q) => [...q, req]);
    return () => { enqueue = null; };
  }, []);

  // Entrada suave a cada diálogo novo da fila.
  useEffect(() => {
    if (!current) return;
    closingRef.current = false;
    setClosing(false);
    progress.setValue(isReducedMotion() ? 1 : 0);
    Animated.timing(progress, {
      toValue: 1, duration: isReducedMotion() ? 0 : 280,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  const answer = useCallback(
    (confirmed: boolean) => {
      if (!current || closingRef.current) return;
      closingRef.current = true;
      setClosing(true);
      // Sai suave primeiro; só então resolve (ex.: apagar anima o
      // card já sem o diálogo na frente) e o próximo da fila entra.
      Animated.timing(progress, {
        toValue: 0, duration: isReducedMotion() ? 0 : 210,
        easing: Easing.in(Easing.cubic), useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        const req = current;
        setQueue((q) => q.filter((r) => r !== req));
        req.resolve(confirmed);
      });
    },
    [current, progress],
  );

  if (!current) return null;
  const { options } = current;
  const destructive = !!options.destructive;
  const icon: DialogIcon =
    options.icon ?? (destructive ? 'trash' : 'info');
  const accent = destructive ? C.danger : C.green;
  const confirmBg = destructive ? C.danger : C.green;
  // Texto sobre o botão: branco no vermelho claro, escuro no
  // vermelho claro do modo escuro; no verde, o onAccent do tema.
  const confirmFg = destructive ? (isDark ? '#3a0d0a' : '#ffffff') : C.onAccent;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={() => answer(false)}
    >
      <Animated.View
        style={[
          styles.backdrop,
          { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }) },
        ]}
      >
        <Pressable
          style={{ flex: 1 }}
          onPress={() => answer(false)}
          accessibilityLabel="Cancelar"
        />
      </Animated.View>
      <View style={styles.center} pointerEvents="box-none">
        <Animated.View
          accessibilityRole="alert"
          style={[
            styles.card,
            {
              opacity: progress,
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1], outputRange: [18, 0],
                  }),
                },
                {
                  scale: progress.interpolate({
                    inputRange: [0, 1], outputRange: [0.93, 1],
                  }),
                },
              ],
            },
          ]}
        >
          <View
            style={[
              styles.iconWrap,
              {
                backgroundColor: destructive
                  ? hexToRgba(C.danger, isDark ? 0.18 : 0.1)
                  : C.greenSoft,
              },
            ]}
          >
            <DialogGlyph icon={icon} color={accent} />
          </View>
          <Text style={styles.title}>{options.title}</Text>
          <Text style={styles.message}>{options.message}</Text>
          <View style={styles.actions}>
            {options.cancelLabel ? (
              <View style={{ flex: 1 }}>
                <PressScale
                  style={styles.cancelBtn}
                  onPress={() => answer(false)}
                  disabled={closing}
                  accessibilityLabel={options.cancelLabel}
                >
                  <Text style={styles.cancelTxt}>{options.cancelLabel}</Text>
                </PressScale>
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <PressScale
                style={[styles.confirmBtn, { backgroundColor: confirmBg }]}
                onPress={() => answer(true)}
                disabled={closing}
                accessibilityLabel={options.confirmLabel}
              >
                <Text style={[styles.confirmTxt, { color: confirmFg }]}>
                  {options.confirmLabel}
                </Text>
              </PressScale>
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
  backdrop: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(8,12,10,0.52)',
  },
  center: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 26,
  },
  card: {
    width: '100%', maxWidth: 420, backgroundColor: C.white,
    borderWidth: 1, borderColor: C.lineL, borderRadius: 28,
    paddingHorizontal: 24, paddingTop: 24, paddingBottom: 22,
    shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 }, elevation: 18,
  },
  iconWrap: {
    width: 64, height: 64, borderRadius: 32, alignSelf: 'center',
    alignItems: 'center', justifyContent: 'center',
  },
  title: {
    color: C.ink, fontSize: 21, fontWeight: '800', textAlign: 'center',
    marginTop: 16, lineHeight: 27,
  },
  message: {
    color: C.mut, fontSize: 15.5, lineHeight: 22, textAlign: 'center',
    marginTop: 8,
  },
  actions: { flexDirection: 'row', gap: 12, marginTop: 22 },
  cancelBtn: {
    height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: C.lineL,
    backgroundColor: C.softCircle, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 12,
  },
  cancelTxt: { color: C.ink, fontWeight: '700', fontSize: 16 },
  confirmBtn: {
    height: 52, borderRadius: 26, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 12,
  },
  confirmTxt: { fontWeight: '800', fontSize: 16 },
});
