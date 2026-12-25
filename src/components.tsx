// Componentes compartilhados + padrão único de animação da i3-Store:
// expansões suaves (altura + fade, seta girando), toque com leve escala e
// respeito ao "reduzir movimento" do sistema. Ícones ficam parados; quem
// anima é o painel.
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Animated, Image, LayoutAnimation,
  Modal, Platform, Pressable, StyleSheet, Text, UIManager, View,
  type StyleProp, type ViewStyle,
} from 'react-native';
import { ACTION_LABEL } from './installed';
import { metaOf } from './meta';
import { C } from './theme';
import type { ActionKind, CatalogApp } from './types';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// "Reduzir movimento" do sistema: lido uma vez e acompanhado ao vivo.
let reducedMotion = false;
AccessibilityInfo.isReduceMotionEnabled()
  .then((v) => { reducedMotion = !!v; })
  .catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => {
  reducedMotion = !!v;
});

export const isReducedMotion = () => reducedMotion;

export function useReducedMotion(): boolean {
  const [value, setValue] = useState(reducedMotion);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => { if (alive) setValue(!!v); })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) =>
      setValue(!!v),
    );
    return () => { alive = false; sub.remove(); };
  }, []);
  return value;
}

const EXPAND_MS = 260;

/** Um padrão só para expandir/recolher: altura suave + fade do conteúdo. */
export function animateLayout() {
  if (reducedMotion) return;
  LayoutAnimation.configureNext({
    duration: EXPAND_MS,
    create: { type: 'easeInEaseOut', property: 'opacity' },
    update: { type: 'easeInEaseOut' },
    delete: { type: 'easeInEaseOut', property: 'opacity' },
  });
}

/** Seta que gira suave entre fechado (⌄) e aberto (⌃). */
export function Chevron({ open, color = C.mut, size = 20 }: {
  open: boolean;
  color?: string;
  size?: number;
}) {
  const rot = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(rot, {
      toValue: open ? 1 : 0,
      duration: reducedMotion ? 0 : EXPAND_MS,
      useNativeDriver: true,
    }).start();
  }, [open, rot]);
  return (
    <Animated.Text
      style={{
        color,
        fontSize: size,
        lineHeight: size + 4,
        transform: [{
          rotate: rot.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }),
        }],
      }}
    >
      ⌄
    </Animated.Text>
  );
}

/** Toque com leve escala/opacidade — padrão de botões e chips. */
export function PressScale({
  children, onPress, style, disabled, accessibilityLabel, accessibilityRole,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'tab' | 'link';
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) =>
    Animated.spring(scale, {
      toValue: v, useNativeDriver: true, speed: 40, bounciness: 0,
    }).start();
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      onPressIn={() => { if (!disabled && !reducedMotion) to(0.97); }}
      onPressOut={() => to(1)}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityRole ?? 'button'}
      accessibilityState={{ disabled: !!disabled }}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Logo({ size = 52 }: { size?: number }) {
  return (
    <Image
      source={require('../assets/i3-store-icon.png')}
      style={{ width: size, height: size, borderRadius: size * 0.28 }}
    />
  );
}

export function AppIcon({ app, size = 64 }: { app: CatalogApp; size?: number }) {
  const meta = metaOf(app.id);
  if (meta.icon) {
    return (
      <Image
        source={meta.icon}
        style={{ width: size, height: size, borderRadius: size * 0.24, backgroundColor: meta.iconBg }}
      />
    );
  }
  return (
    <View
      style={{
        width: size, height: size, borderRadius: size * 0.24, backgroundColor: meta.iconBg,
        alignItems: 'center', justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#fff', fontSize: size * 0.42, fontWeight: '700' }}>{meta.iconLabel}</Text>
    </View>
  );
}

export function ActionButton({
  action, onPress, busy, dark, small, full, label, flex,
}: {
  action: ActionKind;
  onPress: () => void;
  busy?: boolean;
  dark?: boolean;
  small?: boolean;
  full?: boolean;
  /** Rótulo alternativo (ex.: "Abrir" na página do aplicativo). */
  label?: string;
  flex?: boolean;
}) {
  const disabled = action === 'soon' || action === 'unavailable' || busy;
  const bg =
    action === 'soon' || action === 'unavailable'
      ? dark ? C.surf : '#eeece4'
      : C.green;
  const fg = action === 'soon' || action === 'unavailable' ? (dark ? C.mutD : C.mut) : '#fff';
  const btn = (
    <View
      style={[
        styles.actionBtn,
        small && styles.actionBtnSmall,
        full && { alignSelf: 'stretch', height: 54, borderRadius: 27 },
        flex && { flex: 1, height: 52, borderRadius: 26 },
        { backgroundColor: bg },
      ]}
    >
      {busy ? (
        <ActivityIndicator color="#fff" size="small" />
      ) : (
        <Text style={[styles.actionTxt, small && { fontSize: 13 }, { color: fg }]}>
          {label ?? ACTION_LABEL[action]}
        </Text>
      )}
    </View>
  );
  if (flex) {
    // Dentro de uma linha de botões, quem estica é o Pressable de fora.
    return (
      <View style={{ flex: 1 }}>
        <PressScale onPress={onPress} disabled={disabled}>{btn}</PressScale>
      </View>
    );
  }
  return (
    <PressScale onPress={onPress} disabled={disabled}>{btn}</PressScale>
  );
}

function StarGlyph({
  filled, half, size, color, popDelay,
}: {
  filled: boolean;
  half: boolean;
  size: number;
  color: string;
  popDelay: number | null;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (popDelay === null || reducedMotion) return;
    Animated.sequence([
      Animated.delay(popDelay),
      Animated.spring(scale, { toValue: 1.3, useNativeDriver: true, speed: 50, bounciness: 8 }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 4 }),
    ]).start();
  }, [filled, popDelay, scale]);
  return (
    <Animated.Text
      style={{
        fontSize: size, color, lineHeight: size + 6,
        transform: [{ scale }],
      }}
    >
      {filled ? '★' : half ? '⯪' : '☆'}
    </Animated.Text>
  );
}

export function Stars({
  value, size = 18, onPick, color = C.gold, spread,
}: {
  value: number;
  size?: number;
  onPick?: (n: number) => void;
  color?: string;
  /** Estrelas espalhadas pela largura (avaliação do app). */
  spread?: boolean;
}) {
  return (
    <View
      style={
        spread
          ? { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 18 }
          : { flexDirection: 'row', gap: 2 }
      }
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = value >= n - 0.25;
        const half = !filled && value >= n - 0.75;
        const star = (
          <StarGlyph
            filled={filled}
            half={half}
            size={size}
            color={color}
            popDelay={onPick && filled ? (n - 1) * 45 : null}
          />
        );
        return onPick ? (
          <Pressable
            key={n}
            onPress={() => onPick(n)}
            hitSlop={10}
            accessibilityLabel={`${n} estrela${n > 1 ? 's' : ''}`}
            accessibilityRole="button"
          >
            {star}
          </Pressable>
        ) : (
          <View key={n}>{star}</View>
        );
      })}
    </View>
  );
}

export function Avatar({ name, photo, size = 40 }: { name: string; photo?: string; size?: number }) {
  const [err, setErr] = useState(false);
  if (photo && !err) {
    return (
      <Image
        source={{ uri: photo }}
        onError={() => setErr(true)}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.greenSoft }}
      />
    );
  }
  return (
    <View
      style={{
        width: size, height: size, borderRadius: size / 2, backgroundColor: C.green,
        alignItems: 'center', justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.45 }}>
        {(name || '?').trim().charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

/**
 * Seção expansível clara (Suporte para apps, Segurança dos dados...):
 * título + seta em círculo, abre/recolhe com o padrão único de animação.
 * `preview` é um resumo curto visível só enquanto está fechada.
 */
export function Expandable({
  title, children, dark, defaultOpen, preview,
}: {
  title: string;
  children: React.ReactNode;
  dark?: boolean;
  defaultOpen?: boolean;
  preview?: string;
}) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <View style={[styles.expand, dark && { borderBottomColor: C.lineD }]}>
      <Pressable
        onPress={() => { animateLayout(); setOpen((o) => !o); }}
        style={styles.expandHead}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <Text style={[styles.expandTitle, dark && { color: '#fff' }]}>{title}</Text>
        <View style={[styles.circleBtn, dark && { backgroundColor: C.surf }]}>
          <Chevron open={open} color={dark ? C.mutD : C.ink} size={18} />
        </View>
      </Pressable>
      {!open && preview ? <Text style={styles.expandPreview}>{preview}</Text> : null}
      {open ? <View style={{ paddingBottom: 18 }}>{children}</View> : null}
    </View>
  );
}

/** Seta em círculo (→) das seções que abrem outra página. */
export function CircleArrow() {
  return (
    <View style={styles.circleBtn}>
      <Text style={{ color: C.ink, fontSize: 19, fontWeight: '700', lineHeight: 23 }}>→</Text>
    </View>
  );
}

/** Folha inferior simples (login, filtros, avaliação...). */
export function Sheet({
  visible, onClose, title, children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.sheetBackdrop} onPress={onClose} />
      <View style={styles.sheet}>
        <View style={styles.sheetHandle} />
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Fechar">
            <Text style={{ fontSize: 22, color: C.mut }}>✕</Text>
          </Pressable>
        </View>
        {children}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  actionBtn: {
    minWidth: 132, paddingHorizontal: 22, height: 46, borderRadius: 23,
    alignItems: 'center', justifyContent: 'center',
  },
  actionBtnSmall: { minWidth: 104, height: 40, borderRadius: 20, paddingHorizontal: 14 },
  actionTxt: { fontWeight: '700', fontSize: 15, letterSpacing: 0.4 },
  expand: { borderBottomWidth: 1, borderBottomColor: C.lineL },
  expandHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 16, gap: 12,
  },
  expandTitle: { fontSize: 20, fontWeight: '700', color: C.ink, flex: 1 },
  expandPreview: { color: C.mut, fontSize: 15, lineHeight: 21, paddingBottom: 16, marginTop: -6 },
  circleBtn: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: '#f0ede3',
    alignItems: 'center', justifyContent: 'center',
  },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: C.white, borderTopLeftRadius: 26, borderTopRightRadius: 26,
    paddingHorizontal: 22, paddingBottom: 30, maxHeight: '88%',
  },
  sheetHandle: {
    alignSelf: 'center', width: 44, height: 5, borderRadius: 3,
    backgroundColor: '#d8d4c6', marginTop: 10,
  },
  sheetHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 14,
  },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: C.ink },
});
