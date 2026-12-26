// Componentes compartilhados + padrão único de animação da i3-Store:
// expansões suaves (altura medida + fade, seta desenhada girando), toque
// com leve escala, folhas subindo com fundo escurecendo aos poucos e
// respeito ao "reduzir movimento" do sistema. Ícones são desenhados com
// formas vetoriais (barras arredondadas giradas), nunca emoji; quem anima
// é o painel, o ícone só acompanha a direção.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Animated, Easing, Image,
  KeyboardAvoidingView, LayoutAnimation, Modal, Platform, Pressable,
  ScrollView, StyleSheet, Text, UIManager, View,
  type StyleProp, type ViewStyle,
} from 'react-native';
import { ACTION_LABEL } from './installed';
import { metaOf } from './meta';
import { UPDATE_GOLD, useTheme, type Palette } from './theme';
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

export const EXPAND_MS = 300;

/**
 * Entrada de uma página/aba deslizando na direção da navegação:
 * avançando entra da direita, voltando entra da esquerda — o voltar
 * tem a mesma suavidade do ir, só que ao contrário. Leve (36px +
 * fade), sem travar o toque e respeitando "reduzir movimento".
 * Quem usa troca a `key` ao trocar de página para remontar e animar.
 */
export function SlideIn({
  direction = 'forward', distance = 36, durationMs = 260, style, children,
}: {
  direction?: 'forward' | 'back';
  distance?: number;
  durationMs?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const anim = useState(() => new Animated.Value(reducedMotion ? 1 : 0))[0];
  useEffect(() => {
    if (reducedMotion) { anim.setValue(1); return; }
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1, duration: durationMs,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start();
  }, [anim, durationMs]);
  const from = direction === 'forward' ? distance : -distance;
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: anim,
          transform: [{
            translateX: anim.interpolate({
              inputRange: [0, 1], outputRange: [from, 0],
            }),
          }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Um padrão só para mudanças de layout pontuais (altura + fade). */
export function animateLayout() {
  if (reducedMotion) return;
  LayoutAnimation.configureNext({
    duration: EXPAND_MS,
    create: { type: 'easeInEaseOut', property: 'opacity' },
    update: { type: 'easeInEaseOut' },
    delete: { type: 'easeInEaseOut', property: 'opacity' },
  });
}

/**
 * Bolinha-guia dourada de atualização da i3-Store: discreta, porém
 * perceptível, sempre na mesma cor (UPDATE_GOLD). Quem posiciona é o
 * pai (canto da foto, da engrenagem, do card); a borda na cor da
 * superfície separa a bolinha de fotos e fundos. Pulso suave uma vez
 * ao aparecer (sem piscar sem parar), respeitando "reduzir movimento".
 */
export function UpdateDot({ size = 13 }: { size?: number }) {
  const { C } = useTheme();
  const scale = useState(() => new Animated.Value(reducedMotion ? 1 : 0.4))[0];
  useEffect(() => {
    if (reducedMotion) return;
    Animated.sequence([
      Animated.spring(scale, {
        toValue: 1.25, useNativeDriver: true, speed: 30, bounciness: 8,
      }),
      Animated.spring(scale, {
        toValue: 1, useNativeDriver: true, speed: 26, bounciness: 5,
      }),
    ]).start();
  }, [scale]);
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size, height: size, borderRadius: size / 2,
        backgroundColor: UPDATE_GOLD, borderWidth: 2, borderColor: C.white,
        transform: [{ scale }],
      }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Ícones desenhados (vetor com barras arredondadas)                   */
/* ------------------------------------------------------------------ */

/** Barra arredondada girada — tijolo dos ícones desenhados. */
function Bar({
  w, thick, color, rotate, x = 0, y = 0,
}: {
  w: number; thick: number; color: string; rotate: string; x?: number; y?: number;
}) {
  return (
    <View
      style={{
        position: 'absolute', width: w, height: thick, borderRadius: thick / 2,
        backgroundColor: color, left: -w / 2 + x, top: -thick / 2 + y,
        transform: [{ rotate }],
      }}
    />
  );
}

/**
 * Chevron desenhado (⌄) que gira suave entre fechado e aberto.
 * `direction` é para onde ele aponta fechado; aberto gira 180°.
 */
export function Chevron({
  open, color, size = 20, direction = 'down',
}: {
  open: boolean;
  color?: string;
  size?: number;
  direction?: 'down' | 'right' | 'left' | 'up';
}) {
  const rot = useState(() => new Animated.Value(open ? 1 : 0))[0];
  useEffect(() => {
    Animated.timing(rot, {
      toValue: open ? 1 : 0,
      duration: reducedMotion ? 0 : EXPAND_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [open, rot]);
  const { C } = useTheme();
  const base = direction === 'down' ? 0 : direction === 'right' ? -90 : direction === 'left' ? 90 : 180;
  const arm = size * 0.58;
  const thick = Math.max(2.4, size * 0.14);
  const off = size * 0.17;
  return (
    <Animated.View
      style={{
        width: size, height: size, alignItems: 'center', justifyContent: 'center',
        transform: [{
          rotate: rot.interpolate({
            inputRange: [0, 1],
            outputRange: [`${base}deg`, `${base + 180}deg`],
          }),
        }],
      }}
    >
      <View style={{ width: 0, height: 0 }}>
        <Bar w={arm} thick={thick} color={color ?? C.ink} rotate="45deg" x={-off} />
        <Bar w={arm} thick={thick} color={color ?? C.ink} rotate="-45deg" x={off} />
      </View>
    </Animated.View>
  );
}

/** Seta desenhada com haste (→, ←, ↑, ↓). */
export function ArrowIcon({
  color, size = 20, direction = 'right',
}: {
  color?: string;
  size?: number;
  direction?: 'right' | 'left' | 'up' | 'down';
}) {
  const { C } = useTheme();
  const col = color ?? C.ink;
  const base = direction === 'right' ? 0 : direction === 'down' ? 90 : direction === 'left' ? 180 : 270;
  const thick = Math.max(2.4, size * 0.14);
  const head = size * 0.52;
  const headOff = size * 0.16;
  return (
    <View
      style={{
        width: size, height: size, alignItems: 'center', justifyContent: 'center',
        transform: [{ rotate: `${base}deg` }],
      }}
    >
      <View style={{ width: 0, height: 0 }}>
        <Bar w={size * 0.92} thick={thick} color={col} rotate="0deg" x={-size * 0.02} />
        <Bar w={head} thick={thick} color={col} rotate="45deg" x={size * 0.3} y={-headOff} />
        <Bar w={head} thick={thick} color={col} rotate="-45deg" x={size * 0.3} y={headOff} />
      </View>
    </View>
  );
}

/** X desenhado (fechar). */
export function CloseIcon({ color, size = 18 }: { color?: string; size?: number }) {
  const { C } = useTheme();
  const col = color ?? C.mut;
  const thick = Math.max(2.4, size * 0.15);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 0, height: 0 }}>
        <Bar w={size * 0.95} thick={thick} color={col} rotate="45deg" />
        <Bar w={size * 0.95} thick={thick} color={col} rotate="-45deg" />
      </View>
    </View>
  );
}

/** ✓ desenhado. */
export function CheckIcon({ color, size = 14 }: { color?: string; size?: number }) {
  const { C } = useTheme();
  const col = color ?? C.onAccent;
  const thick = Math.max(2.2, size * 0.18);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 0, height: 0 }}>
        <Bar w={size * 0.55} thick={thick} color={col} rotate="45deg" x={-size * 0.24} y={size * 0.1} />
        <Bar w={size * 0.95} thick={thick} color={col} rotate="-50deg" x={size * 0.14} y={-size * 0.06} />
      </View>
    </View>
  );
}

/** Menu ⋮ desenhado (três pontos). */
export function DotsIcon({ color, size = 20 }: { color?: string; size?: number }) {
  const { C } = useTheme();
  const d = Math.max(3.4, size * 0.19);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', gap: size * 0.16 }}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: color ?? C.mut }} />
      ))}
    </View>
  );
}

/** Ícone de ordenação desenhado (linhas decrescentes + seta). */
export function SortIcon({ color, size = 18 }: { color?: string; size?: number }) {
  const { C } = useTheme();
  const thick = Math.max(2.2, size * 0.13);
  return (
    <View style={{ width: size, height: size, justifyContent: 'center', gap: size * 0.22 }}>
      {[0.95, 0.68, 0.42].map((f, i) => (
        <View
          key={i}
          style={{ width: size * f, height: thick, borderRadius: thick / 2, backgroundColor: color ?? C.mut }}
        />
      ))}
    </View>
  );
}

/**
 * Círculo suave com seta — padrão das seções que expandem ou abrem
 * outra janela. Aberto, o círculo ganha o verde suave da loja.
 */
export function CircleArrow({
  open, direction = 'right', size = 38, dark,
}: {
  open?: boolean;
  direction?: 'right' | 'down';
  size?: number;
  dark?: boolean;
}) {
  const { C } = useTheme();
  const bg = useState(() => new Animated.Value(open ? 1 : 0))[0];
  useEffect(() => {
    Animated.timing(bg, {
      toValue: open ? 1 : 0,
      duration: reducedMotion ? 0 : EXPAND_MS,
      useNativeDriver: false,
    }).start();
  }, [open, bg]);
  return (
    <Animated.View
      style={{
        width: size, height: size, borderRadius: size / 2,
        alignItems: 'center', justifyContent: 'center',
        borderWidth: 1,
        borderColor: dark ? C.lineD : C.lineL,
        backgroundColor: bg.interpolate({
          inputRange: [0, 1],
          outputRange: [dark ? C.surf : C.softCircle, C.greenSoft],
        }),
      }}
    >
      {direction === 'down' ? (
        <Chevron open={!!open} color={dark ? C.mutD : C.dgreen} size={size * 0.52} />
      ) : (
        <ArrowIcon color={dark ? C.mutD : C.dgreen} size={size * 0.52} direction="right" />
      )}
    </Animated.View>
  );
}

/** Botão circular de voltar (seta desenhada). */
export function BackButton({
  onPress, label = 'Voltar', dark,
}: {
  onPress: () => void;
  label?: string;
  dark?: boolean;
}) {
  const { C } = useTheme();
  return (
    <PressScale
      onPress={onPress}
      accessibilityLabel={label}
      style={{
        width: 40, height: 40, borderRadius: 20, alignItems: 'center',
        justifyContent: 'center', borderWidth: 1,
        borderColor: dark ? 'rgba(255,255,255,0.25)' : C.lineL,
        backgroundColor: dark ? 'rgba(255,255,255,0.16)' : C.softCircle,
      }}
    >
      <ArrowIcon color={dark ? '#fff' : C.dgreen} size={20} direction="left" />
    </PressScale>
  );
}

/** Toque com leve escala/opacidade — padrão de botões e chips. */
export function PressScale({
  children, onPress, style, disabled, accessibilityLabel, accessibilityRole,
  accessibilityState, hitSlop,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'tab' | 'link';
  accessibilityState?: { disabled?: boolean; selected?: boolean; expanded?: boolean };
  hitSlop?: number;
}) {
  const scale = useState(() => new Animated.Value(1))[0];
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
      hitSlop={hitSlop}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityRole ?? 'button'}
      accessibilityState={{ disabled: !!disabled, ...accessibilityState }}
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
  const { C } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);
  const disabled = action === 'soon' || action === 'unavailable' || busy;
  const bg =
    action === 'soon' || action === 'unavailable'
      ? dark ? C.surf : C.softCircle
      : C.green;
  const fg = action === 'soon' || action === 'unavailable' ? (dark ? C.mutD : C.mut) : C.onAccent;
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
        <ActivityIndicator color={C.onAccent} size="small" />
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

/* ------------------------------------------------------------------ */
/* Estrelas com preenchimento em cascata                               */
/* ------------------------------------------------------------------ */

function StarGlyph({
  frac, size, color, emptyColor, index, burst,
}: {
  /** 0..1 de preenchimento desta estrela. */
  frac: number;
  size: number;
  color: string;
  emptyColor: string;
  index: number;
  /** Pop extra ao tocar na nota que já estava escolhida. */
  burst: number;
}) {
  const filled = frac > 0.5;
  const fill = useState(() => new Animated.Value(frac))[0];
  const scale = useState(() => new Animated.Value(1))[0];
  const rotate = useState(() => new Animated.Value(0))[0];
  const first = useRef(true);
  const prevFilled = useRef(filled);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      fill.setValue(frac);
      prevFilled.current = filled;
      return;
    }
    const was = prevFilled.current;
    prevFilled.current = filled;
    if (reducedMotion) {
      fill.setValue(frac);
      return;
    }
    // Cascata: enchendo vai da esquerda para a direita; esvaziando,
    // da direita para a esquerda. Pop perceptível, sem salto brusco.
    const delay = filled && !was ? index * 55 : !filled && was ? (4 - index) * 40 : 0;
    Animated.sequence([
      Animated.delay(delay),
      Animated.parallel([
        Animated.timing(fill, {
          toValue: frac, duration: 180,
          easing: Easing.out(Easing.cubic), useNativeDriver: false,
        }),
        ...(filled !== was
          ? [
              Animated.sequence([
                Animated.spring(scale, {
                  toValue: filled ? 1.38 : 0.82,
                  useNativeDriver: true, speed: 55, bounciness: 9,
                }),
                Animated.spring(scale, {
                  toValue: 1, useNativeDriver: true, speed: 32, bounciness: 5,
                }),
              ]),
              Animated.sequence([
                Animated.timing(rotate, {
                  toValue: filled ? 1 : -1, duration: 140, useNativeDriver: true,
                }),
                Animated.timing(rotate, {
                  toValue: 0, duration: 180, useNativeDriver: true,
                }),
              ]),
            ]
          : []),
      ]),
    ]).start();
  }, [frac, filled, index, fill, scale, rotate]);

  // Toque na nota já escolhida: sem mudança de preenchimento, mas com pop.
  useEffect(() => {
    if (!burst || reducedMotion) return;
    Animated.sequence([
      Animated.delay(index * 55),
      Animated.spring(scale, { toValue: 1.32, useNativeDriver: true, speed: 55, bounciness: 9 }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 32, bounciness: 5 }),
    ]).start();
  }, [burst, index, scale]);

  const glyph = (c: string, ch: string) => (
    <Text
      style={{
        fontSize: size, lineHeight: size + 6, color: c, textAlign: 'center',
        width: size + 4,
      }}
    >
      {ch}
    </Text>
  );
  return (
    <Animated.View
      style={{
        width: size + 4, height: size + 6,
        transform: [
          { scale },
          { rotate: rotate.interpolate({ inputRange: [-1, 1], outputRange: ['-14deg', '14deg'] }) },
        ],
      }}
    >
      <View style={{ position: 'absolute', left: 0, top: 0 }}>{glyph(emptyColor, '☆')}</View>
      <Animated.View
        style={{
          position: 'absolute', left: 0, top: 0, overflow: 'hidden',
          width: fill.interpolate({ inputRange: [0, 1], outputRange: [0, size + 4] }),
        }}
      >
        {glyph(color, '★')}
      </Animated.View>
    </Animated.View>
  );
}

export function Stars({
  value, size = 18, onPick, color, emptyColor, spread,
}: {
  value: number;
  size?: number;
  onPick?: (n: number) => void;
  color?: string;
  emptyColor?: string;
  /** Estrelas espalhadas pela largura (avaliação do app). */
  spread?: boolean;
}) {
  const { C, isDark } = useTheme();
  const [burst, setBurst] = useState(0);
  // Toque curto detectado no onTouchEnd (além do onPress): dentro do
  // ScrollView da página, o responder do Pressable é cancelado quando o
  // toque assenta a rolagem ou o dedo se move um pouco — era a causa de
  // a estrela "nem sempre funcionar de primeira" (mesmo defeito já
  // corrigido nas capturas de tela). Deduplicação: onTouchEnd + onPress
  // do mesmo toque contam uma vez só.
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const lastPick = useRef<{ n: number; t: number }>({ n: 0, t: 0 });
  const pick = (n: number) => {
    if (!onPick) return;
    const now = Date.now();
    if (lastPick.current.n === n && now - lastPick.current.t < 500) return;
    lastPick.current = { n, t: now };
    if (n === Math.round(value)) setBurst((b) => b + 1);
    onPick(n);
  };
  return (
    <View
      style={
        spread
          ? { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14 }
          : { flexDirection: 'row', gap: 2 }
      }
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const frac = Math.min(1, Math.max(0, value - (n - 1)));
        const star = (
          <StarGlyph
            frac={frac}
            size={size}
            color={color ?? C.gold}
            emptyColor={emptyColor ?? (isDark ? '#55615a' : '#d8d2bd')}
            index={n - 1}
            burst={onPick && n <= Math.round(value) ? burst : 0}
          />
        );
        return onPick ? (
          <Pressable
            key={n}
            onPress={() => pick(n)}
            onTouchStart={(e) => {
              const t = e.nativeEvent;
              touch.current = { x: t.pageX, y: t.pageY, t: Date.now() };
            }}
            onTouchEnd={(e) => {
              const start = touch.current;
              touch.current = null;
              if (!start) return;
              const t = e.nativeEvent;
              const moved = Math.hypot(t.pageX - start.x, t.pageY - start.y);
              if (moved < 16 && Date.now() - start.t < 600) pick(n);
            }}
            onTouchCancel={() => { touch.current = null; }}
            hitSlop={spread ? 6 : 4}
            accessibilityLabel={`${n} estrela${n > 1 ? 's' : ''}`}
            accessibilityRole="button"
            accessibilityState={{ selected: Math.round(value) === n }}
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
  const { C } = useTheme();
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
      <Text style={{ color: C.onAccent, fontWeight: '700', fontSize: size * 0.45 }}>
        {(name || '?').trim().charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Expansão medida (altura + fade)                                     */
/* ------------------------------------------------------------------ */

/**
 * Painel que expande/recolhe com altura animada + fade, numa cópia
 * só do conteúdo. O conteúdo mede a própria altura natural mesmo
 * fechado (absoluto dentro do container clipado, largura cheia) e a
 * altura do container anima entre 0 e essa medida, na mesma
 * duração/easing da seta. Fechado, não recebe toques nem leitor de
 * tela, mas continua montado — nada de montar/desmontar no fim da
 * animação (fonte de salto).
 *
 * Correções da v1.0.7 (Segurança dos dados sobrepondo a seção
 * seguinte/cortada e primeira expansão do Suporte grosseira):
 * 1) `collapsable={false}` no container e no conteúdo: no Android,
 *    Views sem fundo podem ser achatadas (flattening) e o
 *    `overflow: hidden` do container se perdia — o texto absoluto
 *    vazava por cima da seção seguinte durante a animação.
 * 2) Toque ANTES da primeira medição (página recém-aberta, conteúdo
 *    ainda sem onLayout): antes, abrir sem medida caía em altura
 *    natural instantânea (expansão grosseira, sem animação) e só as
 *    seguintes animavam. Agora o painel segura a altura inicial
 *    (0 fechado / natural aberto) até a medida chegar e então anima
 *    de verdade até o alvo.
 * 3) Mudança de medida de 1px (arredondamento) não reinicia a
 *    animação no meio do caminho.
 * Quem nasce aberto (ex.: o resumo da Segurança) já nasce na altura
 * natural, sem pular de 0 para o tamanho final.
 */
export function AnimatedCollapse({
  open, children, style, delayMs = 0, durationMs = EXPAND_MS,
  fadeMs, fadeDelayMs = 0,
}: {
  open: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  delayMs?: number;
  durationMs?: number;
  /** Duração do fade (padrão: quase a da altura). */
  fadeMs?: number;
  /** Atraso só do fade, sem atrasar a altura. */
  fadeDelayMs?: number;
}) {
  const [measured, setMeasured] = useState<number | null>(null);
  const height = useState(() => new Animated.Value(0))[0];
  const opacity = useState(() => new Animated.Value(open ? 1 : 0))[0];
  const initialOpen = useRef(open);
  const firstMeasure = useRef(true);
  const prevOpen = useRef(open);
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (measured === null) return;
    const target = open ? measured : 0;
    const toggled = firstMeasure.current
      ? open !== initialOpen.current
      : prevOpen.current !== open;
    if (firstMeasure.current) {
      firstMeasure.current = false;
      prevOpen.current = open;
      if (open === initialOpen.current) {
        // Nasceu assim e ninguém mexeu: acerta sem animar.
        height.setValue(target);
        opacity.setValue(open ? 1 : 0);
        return;
      }
      // Mexeu antes de medir: parte da altura inicial (natural se
      // nasceu aberto, 0 se nasceu fechado) e anima até o alvo.
      height.setValue(initialOpen.current ? measured : 0);
      opacity.setValue(initialOpen.current ? 1 : 0);
    }
    prevOpen.current = open;
    animRef.current?.stop();
    const fadeDuration = fadeMs ?? Math.max(0, durationMs - 40);
    const anim = Animated.parallel([
      Animated.sequence([
        Animated.delay(reducedMotion || !toggled ? 0 : delayMs),
        Animated.timing(height, {
          toValue: target,
          // Já no estado e o conteúdo mudou de altura (tema, texto,
          // rotação): reajuste rápido, partindo do valor atual.
          duration: reducedMotion ? 0 : toggled ? durationMs : Math.min(durationMs, 200),
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: false,
        }),
      ]),
      Animated.sequence([
        Animated.delay(
          reducedMotion || !toggled ? 0 : delayMs + fadeDelayMs,
        ),
        Animated.timing(opacity, {
          toValue: open ? 1 : 0,
          duration: reducedMotion ? 0 : fadeDuration,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: false,
        }),
      ]),
    ]);
    animRef.current = anim;
    anim.start();
    return () => { anim.stop(); };
  }, [open, measured, height, opacity, delayMs, durationMs, fadeMs, fadeDelayMs]);

  // Antes da primeira medição: quem nasceu aberto e não foi mexido
  // fica em altura natural (conteúdo em fluxo); nos outros casos a
  // altura segura em 0 (fechado) ou natural (aberto mexido, até a
  // medida chegar e a animação de fechamento começar dela).
  const naturalBeforeMeasure = measured === null && initialOpen.current;
  return (
    <Animated.View
      collapsable={false}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      style={[
        {
          position: 'relative', overflow: 'hidden',
          height:
            measured === null
              ? naturalBeforeMeasure
                ? undefined
                : 0
              : height,
          opacity:
            measured === null
              ? initialOpen.current
                ? 1
                : 0
              : opacity,
        },
        style,
      ]}
    >
      <View
        collapsable={false}
        style={
          naturalBeforeMeasure
            ? undefined
            : { position: 'absolute', left: 0, right: 0, top: 0 }
        }
        onLayout={(e) => {
          const h = Math.ceil(e.nativeEvent.layout.height);
          if (h <= 0) return;
          // Primeira medição: acerta a altura animada já aqui, antes
          // do re-render trocar o conteúdo para absoluto — senão um
          // painel que nasce aberto pisca em altura 0 por um frame.
          if (firstMeasure.current) {
            height.setValue(initialOpen.current ? h : 0);
            opacity.setValue(initialOpen.current ? 1 : 0);
          }
          setMeasured((m) =>
            m === h || (m !== null && Math.abs(m - h) <= 1) ? m : h,
          );
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}

/**
 * Seção expansível (Suporte para apps, Segurança dos dados...):
 * título + seta desenhada em círculo suave, abre/recolhe com o padrão
 * único (altura medida + fade). `preview` é um resumo curto visível só
 * enquanto está fechada — curto de verdade (uma frase), senão o
 * fechado parece aberto.
 *
 * Sincronização (correção da v1.0.6): resumo e conteúdo animam AO
 * MESMO TEMPO, na mesma duração (300ms) e easing da seta. Antes era
 * em sequência (resumo recolhia, depois o conteúdo expandia, com
 * atrasos): a altura total caía até perto de zero e subia de novo,
 * a seta terminava antes do conteúdo e, como o resumo de Segurança
 * dos dados tinha quase o mesmo texto do conteúdo completo, o card
 * parecia ficar aberto com a seta girando e a tela saltando. Agora a
 * altura total vai direto da altura do resumo para a do conteúdo
 * (e volta), sem mergulho, sem sobreposição fora do crossfade e com
 * seta e conteúdo terminando juntos.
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
  const { C } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <View style={[styles.expand, dark && { borderBottomColor: C.lineD }]}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        style={({ pressed }) => [styles.expandHead, pressed && { opacity: 0.75 }]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={title}
      >
        <Text style={[styles.expandTitle, dark && { color: C.ink }]}>{title}</Text>
        <CircleArrow open={open} direction="down" dark={dark} />
      </Pressable>
      {preview ? (
        <AnimatedCollapse open={!open} durationMs={EXPAND_MS} fadeMs={150}>
          <Text style={[styles.expandPreview, dark && { color: C.mutD }]}>{preview}</Text>
        </AnimatedCollapse>
      ) : null}
      <AnimatedCollapse open={open} durationMs={EXPAND_MS} fadeMs={230} fadeDelayMs={50}>
        <View style={{ paddingBottom: 18 }}>{children}</View>
      </AnimatedCollapse>
    </View>
  );
}

/**
 * Saída suave ao apagar (avaliação/comentário próprio): o card
 * encolhe (altura na lista vertical, largura no carrossel),
 * desvanece e desliza um pouco; os vizinhos se acomodam sem salto
 * porque o espaço fecha junto. Se `active` voltar a false (o
 * servidor recusou), ele reabre do mesmo jeito. Respeita "reduzir
 * movimento" (some na hora). `fixedWidth` mantém o conteúdo sem
 * refluir enquanto a largura fecha no carrossel.
 */
export function CollapseOut({
  active, axis = 'vertical', fixedWidth, gap = 0, style, children,
}: {
  active: boolean;
  axis?: 'vertical' | 'horizontal';
  fixedWidth?: number;
  /** Espaço entre vizinhos (gap do pai) compensado ao fechar. */
  gap?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const [natural, setNatural] = useState<number | null>(null);
  const progress = useState(() => new Animated.Value(0))[0]; // 0 aberto, 1 fechado
  useEffect(() => {
    Animated.timing(progress, {
      toValue: active ? 1 : 0,
      duration: reducedMotion ? 0 : 340,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [active, progress]);
  const size =
    natural === null
      ? undefined
      : progress.interpolate({ inputRange: [0, 1], outputRange: [natural, 0] });
  return (
    <Animated.View
      collapsable={false}
      pointerEvents={active ? 'none' : 'auto'}
      style={[
        style,
        {
          overflow: 'hidden',
          opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{
            translateX: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [0, axis === 'horizontal' ? -18 : 26],
            }),
          }],
          ...(axis === 'vertical'
            ? { height: size }
            : {
                width: size,
                marginRight: progress.interpolate({
                  inputRange: [0, 1], outputRange: [0, -gap],
                }),
              }),
        },
      ]}
    >
      <View
        style={[
          fixedWidth ? { width: fixedWidth } : undefined,
          axis === 'horizontal' ? { flex: 1 } : undefined,
        ]}
        onLayout={(e) => {
          if (active) return; // não remede fechando
          const v = axis === 'vertical'
            ? e.nativeEvent.layout.height
            : e.nativeEvent.layout.width;
          if (v > 0) setNatural((n) => (n === v ? n : v));
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ */
/* Folha inferior animada                                              */
/* ------------------------------------------------------------------ */

/**
 * Folha inferior (login, avaliação, download...): sobe com fade, o
 * fundo escurece aos poucos, sai deslizando para baixo e o teclado
 * não cobre o conteúdo (KeyboardAvoidingView + rolagem interna).
 * Fechar pelo fundo, pelo X ou pelo voltar do Android anima a saída
 * antes de desmontar.
 */
export function Sheet({
  visible, onClose, title, subtitle, children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { C } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [mounted, setMounted] = useState(visible);
  const progress = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    if (visible) {
      setMounted(true);
      progress.setValue(reducedMotion ? 1 : 0);
      Animated.timing(progress, {
        toValue: 1, duration: reducedMotion ? 0 : 320,
        easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }).start();
    } else if (mounted) {
      Animated.timing(progress, {
        toValue: 0, duration: reducedMotion ? 0 : 240,
        easing: Easing.in(Easing.cubic), useNativeDriver: true,
      }).start(({ finished }) => { if (finished) setMounted(false); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!mounted) return null;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Animated.View
          style={[
            styles.sheetBackdrop,
            { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }) },
          ]}
        >
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Fechar" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheet,
            {
              opacity: progress,
              transform: [{
                translateY: progress.interpolate({
                  inputRange: [0, 1], outputRange: [560, 0],
                }),
              }],
            },
          ]}
        >
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHead}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>{title}</Text>
              {subtitle ? <Text style={styles.sheetSubtitle}>{subtitle}</Text> : null}
            </View>
            <PressScale
              onPress={onClose}
              accessibilityLabel="Fechar"
              hitSlop={8}
              style={styles.sheetClose}
            >
              <CloseIcon color={C.mut} size={16} />
            </PressScale>
          </View>
          <ScrollView
            style={{ flexShrink: 1 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 6 }}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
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
  expandPreview: { color: C.mut, fontSize: 15, lineHeight: 21, paddingBottom: 16 },
  sheetBackdrop: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.48)',
  },
  sheet: {
    marginTop: 'auto',
    backgroundColor: C.white, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingHorizontal: 22, paddingBottom: 26, maxHeight: '90%',
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 24,
    shadowOffset: { width: 0, height: -6 }, elevation: 16,
  },
  sheetHandle: {
    alignSelf: 'center', width: 44, height: 5, borderRadius: 3,
    backgroundColor: C.lineL, marginTop: 10,
  },
  sheetHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 14, gap: 12,
  },
  sheetTitle: { fontSize: 21, fontWeight: '800', color: C.ink },
  sheetSubtitle: { color: C.mut, fontSize: 14, marginTop: 2 },
  sheetClose: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: C.softCircle,
    borderWidth: 1, borderColor: C.lineL,
    alignItems: 'center', justifyContent: 'center',
  },
});
