// Animação de tela por tema (v1.0.4): neve, brilhos, confetes, pétalas,
// folhas, chuva ou estrelas caindo de leve sobre o conteúdo, sem bloquear
// o toque. Partículas desenhadas com Views/Animated (sem biblioteca nova),
// pausadas com o app em segundo plano e desligadas pelo ajuste do usuário
// ou pelo "reduzir movimento" do sistema.
import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated, AppState, Dimensions, Easing, StyleSheet, View,
} from 'react-native';
import { useReducedMotion } from './components';
import { useTheme, type FxKind } from './theme';

const COUNT = 26;
const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

/** Pseudo-aleatório estável por índice: a chuva não muda a cada render. */
function seeded(seed: number) {
  let s = seed * 2654435761 % 4294967296;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

interface ParticleSpec {
  x: number;        // posição horizontal inicial (fração da largura)
  size: number;
  color: string;
  opacity: number;
  duration: number; // queda completa (ms)
  phase: number;    // ponto inicial do ciclo (0..1)
  sway: number;     // amplitude do balanço lateral (px)
  swayMs: number;
  spin: number;     // voltas por queda (confete/folha/pétala)
  twinkleMs: number;
}

function specsFor(fx: FxKind, colors: string[]): ParticleSpec[] {
  const rnd = seeded(fx.length * 131 + 17);
  const pick = () => colors[Math.floor(rnd() * colors.length)] ?? '#ffffff';
  return Array.from({ length: COUNT }, () => {
    const base: ParticleSpec = {
      x: rnd(),
      size: 5,
      color: pick(),
      opacity: 0.7,
      duration: 12000,
      phase: rnd(),
      sway: 14,
      swayMs: 2600 + rnd() * 2200,
      spin: 0,
      twinkleMs: 1600 + rnd() * 1800,
    };
    switch (fx) {
      case 'snow':
        return { ...base, size: 3 + rnd() * 4.5, opacity: 0.45 + rnd() * 0.5,
          duration: 9000 + rnd() * 7000, sway: 10 + rnd() * 16 };
      case 'sparkles':
        return { ...base, size: 7 + rnd() * 8, opacity: 0.5 + rnd() * 0.5,
          duration: 16000 + rnd() * 12000, sway: 6 + rnd() * 10 };
      case 'stars':
        return { ...base, size: 3 + rnd() * 5, opacity: 0.4 + rnd() * 0.55,
          duration: 26000 + rnd() * 18000, sway: 4 + rnd() * 8 };
      case 'confetti':
        return { ...base, size: 6 + rnd() * 5, opacity: 0.65 + rnd() * 0.35,
          duration: 6500 + rnd() * 4500, sway: 16 + rnd() * 22,
          spin: (rnd() > 0.5 ? 1 : -1) * (1 + rnd() * 2) };
      case 'petals':
        return { ...base, size: 8 + rnd() * 7, opacity: 0.5 + rnd() * 0.4,
          duration: 11000 + rnd() * 7000, sway: 22 + rnd() * 26,
          spin: (rnd() > 0.5 ? 1 : -1) * (0.5 + rnd()) };
      case 'leaves':
        return { ...base, size: 9 + rnd() * 8, opacity: 0.5 + rnd() * 0.4,
          duration: 10000 + rnd() * 6500, sway: 24 + rnd() * 28,
          spin: (rnd() > 0.5 ? 1 : -1) * (0.7 + rnd() * 1.2) };
      case 'rain':
        return { ...base, size: 11 + rnd() * 9, opacity: 0.28 + rnd() * 0.3,
          duration: 1500 + rnd() * 1100, sway: 2 };
      default:
        return base;
    }
  });
}

/** Forma de cada partícula, desenhada com Views. */
function ParticleShape({ fx, spec }: { fx: FxKind; spec: ParticleSpec }) {
  const { size, color } = spec;
  switch (fx) {
    case 'confetti':
      return (
        <View style={{
          width: size, height: size * 1.55, borderRadius: 2,
          backgroundColor: color,
        }} />
      );
    case 'petals':
      return (
        <View style={{
          width: size, height: size * 1.35, backgroundColor: color,
          borderTopLeftRadius: size, borderBottomRightRadius: size,
          borderTopRightRadius: size * 0.25, borderBottomLeftRadius: size * 0.25,
        }} />
      );
    case 'leaves':
      return (
        <View style={{
          width: size * 0.72, height: size * 1.3, backgroundColor: color,
          borderTopLeftRadius: size, borderBottomRightRadius: size,
          borderTopRightRadius: size * 0.15, borderBottomLeftRadius: size * 0.15,
        }} />
      );
    case 'rain':
      return (
        <View style={{
          width: 2, height: size, borderRadius: 1, backgroundColor: color,
          transform: [{ rotate: '10deg' }],
        }} />
      );
    case 'sparkles': {
      // Estrelinha de 4 pontas: duas barrinhas finas cruzadas + centro.
      const thin = Math.max(1.6, size * 0.16);
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{
            position: 'absolute', width: thin, height: size, borderRadius: thin,
            backgroundColor: color,
          }} />
          <View style={{
            position: 'absolute', width: size, height: thin, borderRadius: thin,
            backgroundColor: color,
          }} />
          <View style={{
            width: thin * 1.7, height: thin * 1.7, borderRadius: thin,
            backgroundColor: color,
          }} />
        </View>
      );
    }
    default: // snow / stars: bolinha
      return (
        <View style={{
          width: size, height: size, borderRadius: size / 2,
          backgroundColor: color,
        }} />
      );
  }
}

function Particle({ fx, spec, running }: {
  fx: FxKind; spec: ParticleSpec; running: boolean;
}) {
  const [fall] = useState(() => new Animated.Value(spec.phase));
  const [sway] = useState(() => new Animated.Value(0));
  const [twinkle] = useState(() => new Animated.Value(0.5));

  useEffect(() => {
    if (!running) return;
    const loops: Animated.CompositeAnimation[] = [];
    // Queda: completa o ciclo a partir da fase inicial e repete em loop.
    let cancelled = false;
    const fallLoop = () => {
      if (cancelled) return;
      fall.setValue(0);
      const anim = Animated.timing(fall, {
        toValue: 1, duration: spec.duration,
        easing: Easing.linear, useNativeDriver: true,
      });
      loops.push(anim);
      anim.start(({ finished }) => { if (finished) fallLoop(); });
    };
    const first = Animated.timing(fall, {
      toValue: 1, duration: spec.duration * (1 - spec.phase),
      easing: Easing.linear, useNativeDriver: true,
    });
    loops.push(first);
    first.start(({ finished }) => { if (finished) fallLoop(); });

    const swayAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(sway, {
          toValue: 1, duration: spec.swayMs,
          easing: Easing.inOut(Easing.sin), useNativeDriver: true,
        }),
        Animated.timing(sway, {
          toValue: -1, duration: spec.swayMs * 2,
          easing: Easing.inOut(Easing.sin), useNativeDriver: true,
        }),
        Animated.timing(sway, {
          toValue: 0, duration: spec.swayMs,
          easing: Easing.inOut(Easing.sin), useNativeDriver: true,
        }),
      ]),
    );
    loops.push(swayAnim);
    swayAnim.start();

    if (fx === 'sparkles' || fx === 'stars') {
      const tw = Animated.loop(
        Animated.sequence([
          Animated.timing(twinkle, {
            toValue: 1, duration: spec.twinkleMs / 2,
            easing: Easing.inOut(Easing.sin), useNativeDriver: true,
          }),
          Animated.timing(twinkle, {
            toValue: 0.15, duration: spec.twinkleMs / 2,
            easing: Easing.inOut(Easing.sin), useNativeDriver: true,
          }),
        ]),
      );
      loops.push(tw);
      tw.start();
    }
    return () => {
      cancelled = true;
      loops.forEach((a) => a.stop());
    };
  }, [running, fx, spec, fall, sway, twinkle]);

  const translateY = fall.interpolate({
    inputRange: [0, 1], outputRange: [-36, SCREEN_H + 36],
  });
  const translateX = sway.interpolate({
    inputRange: [-1, 1], outputRange: [-spec.sway, spec.sway],
  });
  const rotate = fall.interpolate({
    inputRange: [0, 1], outputRange: ['0deg', `${spec.spin * 360}deg`],
  });
  const twinkling = fx === 'sparkles' || fx === 'stars';
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: spec.x * SCREEN_W,
        top: 0,
        opacity: twinkling
          ? twinkle.interpolate({
              inputRange: [0.15, 1],
              outputRange: [spec.opacity * 0.25, spec.opacity],
            })
          : spec.opacity,
        transform: [
          { translateY },
          { translateX },
          ...(spec.spin ? [{ rotate }] : []),
          ...(twinkling
            ? [{
                scale: twinkle.interpolate({
                  inputRange: [0.15, 1], outputRange: [0.6, 1.1],
                }),
              }]
            : []),
        ],
      }}
    >
      <ParticleShape fx={fx} spec={spec} />
    </Animated.View>
  );
}

/** Camada de partículas do tema atual, sobre o conteúdo e sem bloquear toque. */
export function SeasonalFX() {
  const { fx, fxColors, prefs } = useTheme();
  const reduced = useReducedMotion();
  const [foreground, setForeground] = useState(
    AppState.currentState === 'active' || AppState.currentState == null,
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) =>
      setForeground(s === 'active'),
    );
    return () => sub.remove();
  }, []);

  const specs = useMemo(
    () => (fx === 'none' ? [] : specsFor(fx, fxColors)),
    [fx, fxColors],
  );
  if (fx === 'none' || !prefs.fxEnabled || reduced || !prefs.loaded) return null;
  return (
    <View style={styles.layer} pointerEvents="none">
      {specs.map((spec, i) => (
        <Particle key={`${fx}-${i}`} fx={fx} spec={spec} running={foreground} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    overflow: 'hidden',
  },
});
