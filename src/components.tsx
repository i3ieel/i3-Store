import React, { useState } from 'react';
import {
  ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, View,
} from 'react-native';
import { ACTION_LABEL } from './installed';
import { metaOf } from './meta';
import { C } from './theme';
import type { ActionKind, CatalogApp } from './types';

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
  action, onPress, busy, dark, small, full,
}: {
  action: ActionKind;
  onPress: () => void;
  busy?: boolean;
  dark?: boolean;
  small?: boolean;
  full?: boolean;
}) {
  const disabled = action === 'soon' || action === 'unavailable' || busy;
  const bg =
    action === 'soon' || action === 'unavailable'
      ? dark ? C.surf : '#eeece4'
      : C.green;
  const fg = action === 'soon' || action === 'unavailable' ? (dark ? C.mutD : C.mut) : '#fff';
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [
        styles.actionBtn,
        small && styles.actionBtnSmall,
        full && { alignSelf: 'stretch', height: 54, borderRadius: 27 },
        { backgroundColor: bg, opacity: pressed ? 0.85 : 1 },
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
    >
      {busy ? (
        <ActivityIndicator color="#fff" size="small" />
      ) : (
        <Text style={[styles.actionTxt, small && { fontSize: 13 }, { color: fg }]}>
          {ACTION_LABEL[action]}
        </Text>
      )}
    </Pressable>
  );
}

export function Stars({
  value, size = 18, onPick, color = C.gold,
}: {
  value: number;
  size?: number;
  onPick?: (n: number) => void;
  color?: string;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = value >= n - 0.25;
        const half = !filled && value >= n - 0.75;
        const star = (
          <Text style={{ fontSize: size, color, lineHeight: size + 4 }}>
            {filled ? '★' : half ? '⯪' : '☆'}
          </Text>
        );
        return onPick ? (
          <Pressable key={n} onPress={() => onPick(n)} hitSlop={6} accessibilityLabel={`${n} estrelas`}>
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

export function Expandable({
  title, children, dark, defaultOpen,
}: {
  title: string;
  children: React.ReactNode;
  dark?: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <View style={[styles.expand, dark && { borderBottomColor: C.lineD }]}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        style={styles.expandHead}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <Text style={[styles.expandTitle, dark && { color: '#fff' }]}>{title}</Text>
        <Text style={{ color: dark ? C.mutD : C.mut, fontSize: 20 }}>{open ? '⌃' : '⌄'}</Text>
      </Pressable>
      {open ? <View style={{ paddingBottom: 16 }}>{children}</View> : null}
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
    paddingVertical: 16,
  },
  expandTitle: { fontSize: 19, fontWeight: '700', color: C.ink },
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
