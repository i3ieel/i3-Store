// Notas e avaliações + comentários (mesmos dados do site), no estilo da
// referência aprovada adaptado ao tema (claro/escuro/festivo): resumo
// com média e barras reais, carrossel horizontal de comentários
// espiando o próximo e janela completa com chips de filtro e
// ordenação. O resumo NUNCA some: sem avaliações ele apenas zera
// (0,0, estrelas vazias, barras vazias, 0 avaliações) com os valores
// descendo/subindo animados ao apagar/publicar — nada de bloco
// sumindo e a tela saltando (correção da v1.0.6). Ao lado fica o
// card "Ver todas as avaliações" (avaliar é pelas
// estrelas no topo da página; o GitHub do Gabriel mora no Suporte).
// O carrossel e a janela completa são duas renderizações dos mesmos
// dados: cada uma tem identidade e handlers próprios (menu, respostas,
// editor), para um toque numa nunca abrir o editor na outra.
// Uma avaliação por perfil em cada aplicativo, editável; estrelas em
// rascunho só viram nota ao salvar — fechar sem salvar reverte.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, Modal, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import {
  deleteReply, deleteReview, friendlyApiError, postReply, postReview, postVote,
  type PostedReview,
} from './api';
import {
  AnimatedCollapse, AppIcon, Avatar, BackButton, CheckIcon, CircleArrow,
  CollapseOut, DotsIcon, PressScale, Sheet, SortIcon, Stars, animateLayout,
  isReducedMotion,
} from './components';
import { showConfirm, showInfo } from './dialog';
import type { CloudUser } from './firebase';
import { autoTheme, useTheme, type Palette, type ThemeId } from './theme';
import type { AppStats, CatalogApp, Review, StatsReloadResult } from './types';
import { fmtDateShort, relativeDayLabel } from './utils';

type Filter = 'all' | 'positive' | 'negative' | 1 | 2 | 3 | 4 | 5;
type Sort = 'relevant' | 'recent' | 'oldest';
type Scope = 'carousel' | 'full';

const RATING_LABELS = ['', 'Péssimo', 'Ruim', 'Regular', 'Bom', 'Ótimo'];
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'positive', label: 'Positivas' },
  { key: 'negative', label: 'Críticas' },
  { key: 5, label: '5 ★' },
  { key: 4, label: '4 ★' },
  { key: 3, label: '3 ★' },
  { key: 2, label: '2 ★' },
  { key: 1, label: '1 ★' },
];
const SORTS: { key: Sort; label: string }[] = [
  { key: 'relevant', label: 'Mais relevantes' },
  { key: 'recent', label: 'Mais recentes' },
  { key: 'oldest', label: 'Mais antigos' },
];
// Cores de voto (fixas de propósito: verde no like, vermelho no dislike,
// em qualquer tema).
const LIKE_COLOR = '#159947';
const DISLIKE_COLOR = '#d93a2b';
const PENDING_TTL_MS = 10 * 60 * 1000;

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, isReducedMotion() ? 0 : ms));

const isLoginError = (e: any) => {
  const code = String(e?.code ?? e?.message ?? '');
  return code.includes('login-required') || code.includes('invalid-login');
};

/**
 * Número do resumo contando suave até o valor real: publicar faz a
 * média/contagem subir, apagar a última faz descer até zero — o
 * bloco fica no lugar, só os valores zeram (sem salto de layout).
 * Na primeira aparição também sobe de 0 até o valor real.
 */
function AnimatedNumber({
  value, format, style,
}: {
  value: number;
  format: (v: number) => string;
  style?: any;
}) {
  const anim = useState(() => new Animated.Value(0))[0];
  const [shown, setShown] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    const id = anim.addListener(({ value: v }) => setShown(v));
    return () => anim.removeListener(id);
  }, [anim]);
  useEffect(() => {
    const fromZero = first.current;
    first.current = false;
    if (isReducedMotion()) {
      anim.setValue(value);
      setShown(value);
      return;
    }
    Animated.timing(anim, {
      toValue: value,
      duration: fromZero && value === 0 ? 0 : 620,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [value, anim]);
  return <Text style={style}>{format(shown)}</Text>;
}

const fmtAvg = (v: number) =>
  (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
const fmtCount = (v: number) => String(Math.round(v));

/** Barra da distribuição enchendo/esvaziando suave até o valor real. */
function DistBar({ pct, index }: { pct: number; index: number }) {
  const { C } = useTheme();
  const styles = useMemo(() => makeStyles(C, false), [C]);
  const w = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(w, {
      toValue: pct,
      duration: isReducedMotion() ? 0 : 520,
      delay: isReducedMotion() ? 0 : index * 60,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [pct, index, w]);
  return (
    <View style={styles.distTrack}>
      <Animated.View
        style={[
          styles.distFill,
          { width: w.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) },
        ]}
      />
    </View>
  );
}

/**
 * Mãozinha de contorno igual à foto do Gabriel (estilo YouTube):
 * desenho vetorial de verdade (SVG), contorno grosso e arredondado,
 * punho separado à esquerda e polegar para cima; o dislike é a
 * mesma mão virada. Sem voto: só o contorno na cor do texto.
 * Votado: preenchida — verde no like, vermelho no dislike.
 * (Antes era montada com Views e o contorno saía fino/torto no
 * celular dele — correção da v1.0.8.)
 */
function ThumbIcon({
  kind, filled, surface,
}: {
  kind: 'up' | 'down';
  filled: boolean;
  surface: string;
}) {
  const { C } = useTheme();
  const voteColor = kind === 'up' ? LIKE_COLOR : DISLIKE_COLOR;
  const stroke = filled ? voteColor : C.ink;
  const fill = filled ? voteColor : 'none';
  return (
    <View
      style={{
        width: 27, height: 27,
        transform: [{ rotate: kind === 'down' ? '180deg' : '0deg' }],
      }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={27} height={27} viewBox="0 0 24 24">
        {/* punho */}
        <Rect
          x={2.4} y={11} width={4.7} height={9.9} rx={1.7}
          fill={fill} stroke={stroke} strokeWidth={2.15}
        />
        {/* mão com o polegar para cima */}
        <Path
          d="M9.3 20.9 L9.3 12.9 C9.3 10.1 10.1 7.5 11.4 5.1
             C12.1 3.8 13.9 3.5 14.7 4.6 C15.4 5.5 15.2 7.6 14.8 9.3
             L14.5 10.6 L19.1 10.6 C20.4 10.6 21.3 11.7 21 13
             L19.8 18.9 C19.5 20.1 18.5 20.9 17.3 20.9 Z"
          fill={fill} stroke={stroke} strokeWidth={2.15}
          strokeLinejoin="round" strokeLinecap="round"
        />
        {/* separação do punho quando preenchida */}
        {filled ? (
          <Path
            d="M7.1 12.2 L7.1 19.7"
            stroke={surface} strokeWidth={1.7} strokeLinecap="round"
            fill="none"
          />
        ) : null}
      </Svg>
    </View>
  );
}

/**
 * Símbolo da festividade/estação do tema AUTOMÁTICO (data de hoje),
 * desenhado com formas vetoriais numa caixinha de 26px: árvore de
 * Natal, fogos do Ano Novo, máscara de Carnaval, ovo de Páscoa,
 * bandeirinha junina, abóbora de Halloween, sol do Verão, folha do
 * Outono, floco do Inverno e flor da Primavera. Aparece por um
 * instante ao votar e volta para a mãozinha preenchida.
 */
function SeasonalSymbol({ theme, surface }: { theme: ThemeId; surface: string }) {
  const bar = (
    left: number, top: number, width: number, height: number,
    color: string, rotate = '0deg', radius = height / 2,
  ) => (
    <View
      style={{
        position: 'absolute', left, top, width, height,
        borderRadius: radius, backgroundColor: color,
        transform: [{ rotate }],
      }}
    />
  );
  const dot = (left: number, top: number, size: number, color: string) =>
    bar(left, top, size, size, color, '0deg', size / 2);
  // Triângulo desenhado com bordas (árvore/bandeirinha).
  const triangle = (
    left: number, top: number, half: number, height: number, color: string,
  ) => (
    <View
      style={{
        position: 'absolute', left, top, width: 0, height: 0,
        borderLeftWidth: half, borderRightWidth: half,
        borderBottomWidth: height,
        borderLeftColor: 'transparent', borderRightColor: 'transparent',
        borderBottomColor: color,
      }}
    />
  );

  const triangleDown = (
    left: number, top: number, half: number, height: number, color: string,
  ) => (
    <View
      style={{
        position: 'absolute', left, top, width: 0, height: 0,
        borderLeftWidth: half, borderRightWidth: half,
        borderTopWidth: height,
        borderLeftColor: 'transparent', borderRightColor: 'transparent',
        borderTopColor: color,
      }}
    />
  );

  let glyph: React.ReactNode;
  switch (theme) {
    case 'natal':
      glyph = (
        <>
          {dot(11, 0.5, 4, '#f7b500')}
          {triangle(8, 3.5, 5, 6.5, '#1e8a4c')}
          {triangle(5.5, 8, 7.5, 7.5, '#177245')}
          {triangle(3, 13, 10, 8, '#0f5c36')}
          {bar(11.4, 20.5, 3.2, 4.5, '#8a5a2b', '0deg', 1.2)}
          {dot(9, 11.5, 2.6, '#e05252')}
          {dot(15, 16, 2.6, '#f7b500')}
          {dot(10.5, 17.5, 2.4, '#4aa8e0')}
        </>
      );
      break;
    case 'ano-novo':
      glyph = (
        <>
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <View
              key={deg}
              style={{
                position: 'absolute', left: 12, top: 12, width: 2.2, height: 9,
                borderRadius: 1.1, backgroundColor: '#f0a500',
                transform: [{ rotate: `${deg}deg` }, { translateY: -8 }],
              }}
            />
          ))}
          {dot(10.5, 10.5, 5, '#f7b500')}
          {dot(3, 3, 3, '#e05252')}
          {dot(20, 4, 3, '#4aa8e0')}
          {dot(20.5, 19, 3, '#1e8a4c')}
        </>
      );
      break;
    case 'carnaval':
      glyph = (
        <>
          {bar(2, 7, 22, 11, '#b0307a', '0deg', 5.5)}
          {bar(2, 13.5, 22, 6, '#b0307a', '0deg', 3)}
          {bar(6, 10.5, 5.5, 3.4, surface)}
          {bar(14.5, 10.5, 5.5, 3.4, surface)}
          {dot(4.5, 3.5, 3.4, '#f29900')}
          {dot(11.3, 2.5, 3.4, '#1e8a4c')}
          {dot(18, 3.5, 3.4, '#4aa8e0')}
          {dot(11.3, 20, 3.4, '#f7b500')}
        </>
      );
      break;
    case 'pascoa':
      glyph = (
        <View
          style={{
            position: 'absolute', left: 5.5, top: 2, width: 15, height: 21,
            borderRadius: 8, backgroundColor: '#e08bb0', overflow: 'hidden',
          }}
        >
          {bar(0, 7, 15, 3.4, '#ffffff', '0deg', 0)}
          {bar(0, 13.5, 15, 3.4, '#f7b500', '0deg', 0)}
          {dot(3.5, 2.8, 2.8, '#ffffff')}
          {dot(9, 2.8, 2.8, '#ffffff')}
        </View>
      );
      break;
    case 'festa-junina':
      glyph = (
        <>
          {bar(0.5, 3.2, 25, 2, '#8a5a2b', '6deg')}
          {triangleDown(2.5, 4.6, 4.2, 8.5, '#e05252')}
          {triangleDown(10.8, 5.6, 4.2, 8.5, '#4aa8e0')}
          {triangleDown(19, 6.6, 4.2, 8.5, '#f7b500')}
          {dot(5, 18.5, 3.6, '#f29900')}
          {dot(11.2, 20, 3.6, '#1e8a4c')}
          {dot(17.5, 18.5, 3.6, '#b0307a')}
        </>
      );
      break;
    case 'halloween':
      glyph = (
        <>
          {bar(11.6, 1.5, 3, 5, '#1e8a4c', '12deg', 1.4)}
          <View
            style={{
              position: 'absolute', left: 2.5, top: 6, width: 21, height: 17,
              borderRadius: 8.5, backgroundColor: '#e07b1f',
            }}
          />
          {bar(8.2, 7, 2, 15, '#c25e10')}
          {bar(15.8, 7, 2, 15, '#c25e10')}
          {triangle(6.5, 12.5, 2.2, 3.4, '#3a2410')}
          {triangle(15, 12.5, 2.2, 3.4, '#3a2410')}
          {bar(8.5, 18.2, 9, 2.4, '#3a2410')}
        </>
      );
      break;
    case 'verao':
      glyph = (
        <>
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <View
              key={deg}
              style={{
                position: 'absolute', left: 12, top: 12, width: 2.6, height: 6,
                borderRadius: 1.3, backgroundColor: '#f29900',
                transform: [{ rotate: `${deg}deg` }, { translateY: -9.5 }],
              }}
            />
          ))}
          {dot(7, 7, 12, '#f7b500')}
          {dot(10, 10, 6, '#ffd76a')}
        </>
      );
      break;
    case 'outono':
      glyph = (
        <>
          <View
            style={{
              position: 'absolute', left: 5, top: 3, width: 15, height: 19,
              borderTopLeftRadius: 2, borderTopRightRadius: 12,
              borderBottomLeftRadius: 12, borderBottomRightRadius: 2,
              backgroundColor: '#c25e10',
              transform: [{ rotate: '24deg' }],
            }}
          />
          {bar(12, 4, 2, 19, '#8a3d08', '24deg')}
          {bar(6.5, 20.5, 7, 2.4, '#8a5a2b', '-32deg')}
        </>
      );
      break;
    case 'inverno':
      glyph = (
        <>
          {[0, 60, 120].map((deg) => (
            <View
              key={deg}
              style={{
                position: 'absolute', left: 11.8, top: 2, width: 2.4, height: 22,
                borderRadius: 1.2, backgroundColor: '#4aa8e0',
                transform: [{ rotate: `${deg}deg` }],
              }}
            />
          ))}
          {dot(10.5, 10.5, 5, '#7fb3d9')}
        </>
      );
      break;
    case 'primavera':
      glyph = (
        <>
          {[0, 72, 144, 216, 288].map((deg) => (
            <View
              key={deg}
              style={{
                position: 'absolute', left: 9.5, top: 9.5, width: 7, height: 7,
                borderRadius: 3.5, backgroundColor: '#e08bb0',
                transform: [{ rotate: `${deg}deg` }, { translateY: -7.5 }],
              }}
            />
          ))}
          {dot(9.5, 9.5, 7, '#f7b500')}
          {bar(12, 18, 2.2, 7, '#1e8a4c', '8deg')}
        </>
      );
      break;
    default:
      // Padrão (fora de festividade/estação): brilho dourado caprichado.
      glyph = (
        <>
          {bar(11.6, 1.5, 2.8, 23, '#f0a500')}
          {bar(1.5, 11.6, 23, 2.8, '#f0a500')}
          {bar(11.6, 4.5, 2.8, 17, '#f7b500', '45deg')}
          {bar(11.6, 4.5, 2.8, 17, '#f7b500', '-45deg')}
          {dot(10, 10, 6, '#ffd76a')}
        </>
      );
  }
  return (
    <View
      style={{ width: 26, height: 26 }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {glyph}
    </View>
  );
}

/**
 * Polegar de voto com animação caprichada (refeita na v1.0.8 — a
 * anterior ficou ruim no celular do Gabriel):
 * - toque aperta a mãozinha (escala) e solta com elástico;
 * - ao votar, ela dá um salto com giro leve, VIRA (flip) para o
 *   símbolo da festividade/estação do tema automático (Natal =
 *   árvore), com brilhos dourados explodindo ao redor, segura um
 *   instante e vira de volta já preenchida na cor do voto;
 * - a contagem dá um pop junto;
 * - desfazer o voto só volta ao contorno com um pop menor.
 * Tudo suave e perceptível (~1,1s), sem bloquear o toque (votar de
 * novo no meio reinicia limpo). Respeita "reduzir movimento".
 */
function ThumbButton({
  kind, count, voted, surface, onPress,
}: {
  kind: 'up' | 'down';
  count?: number;
  voted: boolean;
  surface: string;
  onPress: () => void;
}) {
  const { C } = useTheme();
  const styles = useMemo(() => makeStyles(C, false), [C]);
  const scale = useState(() => new Animated.Value(1))[0];
  const flip = useState(() => new Animated.Value(0))[0]; // 0 mão, 1 símbolo
  const burst = useState(() => new Animated.Value(0))[0];
  const countScale = useState(() => new Animated.Value(1))[0];
  const [symbolOn, setSymbolOn] = useState(false);
  const first = useRef(true);
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    animRef.current?.stop();
    // Contagem acompanha com um pop.
    countScale.setValue(1);
    if (!isReducedMotion()) {
      Animated.sequence([
        Animated.spring(countScale, {
          toValue: 1.45, speed: 70, bounciness: 6, useNativeDriver: true,
        }),
        Animated.spring(countScale, {
          toValue: 1, speed: 30, bounciness: 8, useNativeDriver: true,
        }),
      ]).start();
    }
    if (isReducedMotion() || !voted) {
      flip.setValue(0);
      burst.setValue(0);
      setSymbolOn(false);
      if (!isReducedMotion()) {
        Animated.sequence([
          Animated.spring(scale, {
            toValue: 1.28, speed: 60, bounciness: 7, useNativeDriver: true,
          }),
          Animated.spring(scale, {
            toValue: 1, speed: 30, bounciness: 9, useNativeDriver: true,
          }),
        ]).start();
      } else {
        scale.setValue(1);
      }
      return;
    }
    setSymbolOn(true);
    flip.setValue(0);
    burst.setValue(0);
    scale.setValue(1);
    const anim = Animated.sequence([
      // Salto da mãozinha já preenchida…
      Animated.spring(scale, {
        toValue: 1.38, speed: 52, bounciness: 9, useNativeDriver: true,
      }),
      // …virando para o símbolo da época, com brilhos ao redor…
      Animated.parallel([
        Animated.timing(flip, {
          toValue: 1, duration: 300,
          easing: Easing.inOut(Easing.cubic), useNativeDriver: true,
        }),
        Animated.timing(burst, {
          toValue: 1, duration: 520,
          easing: Easing.out(Easing.cubic), useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 1.22, speed: 30, bounciness: 7, useNativeDriver: true,
        }),
      ]),
      Animated.delay(430),
      // …e virando de volta para a mãozinha preenchida colorida.
      Animated.parallel([
        Animated.timing(flip, {
          toValue: 0, duration: 300,
          easing: Easing.inOut(Easing.cubic), useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 1, speed: 28, bounciness: 10, useNativeDriver: true,
        }),
      ]),
    ]);
    animRef.current = anim;
    anim.start(({ finished }) => { if (finished) setSymbolOn(false); });
    return () => { anim.stop(); };
  }, [voted, scale, flip, burst, countScale]);

  const thumbFlip = {
    opacity: flip.interpolate({
      inputRange: [0, 0.45, 0.55, 1], outputRange: [1, 1, 0, 0],
    }),
    transform: [{
      scaleX: flip.interpolate({
        inputRange: [0, 0.5, 1], outputRange: [1, 0.08, 1],
      }),
    }],
  };
  const symbolFlip = {
    opacity: flip.interpolate({
      inputRange: [0, 0.45, 0.55, 1], outputRange: [0, 0, 1, 1],
    }),
    transform: [
      {
        scaleX: flip.interpolate({
          inputRange: [0, 0.5, 1], outputRange: [1, 0.08, 1],
        }),
      },
      {
        scale: flip.interpolate({
          inputRange: [0, 1], outputRange: [0.85, 1.12],
        }),
      },
    ],
  };
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        if (!isReducedMotion()) {
          Animated.spring(scale, {
            toValue: 0.82, speed: 80, bounciness: 3, useNativeDriver: true,
          }).start();
        }
      }}
      onPressOut={() => {
        if (!isReducedMotion() && !voted) {
          Animated.spring(scale, {
            toValue: 1, speed: 36, bounciness: 10, useNativeDriver: true,
          }).start();
        }
      }}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityState={{ selected: voted }}
      accessibilityLabel={kind === 'up' ? 'Achei útil' : 'Não achei útil'}
      style={styles.thumbBtn}
    >
      <Animated.View
        style={{ width: 27, height: 27, transform: [{ scale }] }}
      >
        <Animated.View style={thumbFlip}>
          <ThumbIcon kind={kind} filled={voted} surface={surface} />
        </Animated.View>
        {symbolOn ? (
          <Animated.View
            pointerEvents="none"
            style={[
              { position: 'absolute', left: 0.5, top: 0.5 },
              symbolFlip,
            ]}
          >
            <SeasonalSymbol theme={autoTheme()} surface={surface} />
          </Animated.View>
        ) : null}
        {/* Brilhos dourados explodindo ao votar. */}
        {symbolOn
          ? [0, 60, 120, 180, 240, 300].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <Animated.View
                  key={deg}
                  pointerEvents="none"
                  style={{
                    position: 'absolute', left: 11.5, top: 11.5,
                    width: 4, height: 4, borderRadius: 2,
                    backgroundColor: '#f7b500',
                    opacity: burst.interpolate({
                      inputRange: [0, 0.25, 1], outputRange: [0, 1, 0],
                    }),
                    transform: [
                      {
                        translateX: burst.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, Math.cos(rad) * 21],
                        }),
                      },
                      {
                        translateY: burst.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, Math.sin(rad) * 21],
                        }),
                      },
                      {
                        scale: burst.interpolate({
                          inputRange: [0, 0.4, 1],
                          outputRange: [0.5, 1.25, 0.4],
                        }),
                      },
                    ],
                  }}
                />
              );
            })
          : null}
      </Animated.View>
      {count !== undefined ? (
        <Animated.Text
          style={[
            styles.thumbCount,
            voted && { color: kind === 'up' ? LIKE_COLOR : DISLIKE_COLOR },
            { transform: [{ scale: countScale }] },
          ]}
        >
          {count}
        </Animated.Text>
      ) : null}
    </Pressable>
  );
}

/** Rótulo da nota escolhida (Péssimo…Ótimo) com entrada suave. */
function RatingLabel({ stars }: { stars: number }) {
  const { C, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(C, isDark), [C, isDark]);
  const anim = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    anim.setValue(isReducedMotion() ? 1 : 0);
    Animated.spring(anim, {
      toValue: 1, useNativeDriver: true, speed: 34, bounciness: 7,
    }).start();
  }, [stars, anim]);
  return (
    <Animated.View
      style={[
        styles.ratingPill,
        {
          opacity: anim,
          transform: [{
            scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }),
          }],
        },
      ]}
    >
      <Text style={styles.ratingPillTxt}>{RATING_LABELS[stars]}</Text>
    </Animated.View>
  );
}

interface VoteOverride {
  myVote: 'up' | 'down' | null;
  up: number;
  down: number;
}

type PendingAction =
  | { kind: 'form'; stars: number | null; at: number }
  | { kind: 'submitReview'; at: number }
  | { kind: 'replyOpen'; scope: Scope; reviewId: string; at: number }
  | { kind: 'replySubmit'; scope: Scope; reviewId: string; at: number }
  | { kind: 'vote'; reviewId: string; vote: 'up' | 'down'; at: number };

export function Reviews({
  app, stats, user, onRequireLogin, reload, onConfirmedReview,
  onDeletedReview, formRequest, onFormClose, registerBack,
}: {
  app: CatalogApp;
  stats: AppStats | null;
  user: CloudUser | null;
  onRequireLogin: () => void;
  reload: (opts?: { fresh?: boolean }) => Promise<StatsReloadResult>;
  /** POST confirmou: insere a avaliação na tela já (otimista confirmado). */
  onConfirmedReview: (posted: PostedReview) => void;
  /** DELETE confirmou: tira da tela já, sem ressuscitar em leitura velha. */
  onDeletedReview: (id: string) => void;
  /** Pedido vindo das estrelas/"Escreva uma resenha" do topo da página. */
  formRequest?: { stars: number | null; nonce: number } | null;
  /** Formulário fechou (salvando ou não): o rascunho do topo reverte. */
  onFormClose?: () => void;
  /** Registra o voltar da janela completa na pilha do voltar Android. */
  registerBack?: (fn: (() => boolean) | null) => void;
}) {
  const { C, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(C, isDark), [C, isDark]);
  const { width: SCREEN_W } = useWindowDimensions();
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('relevant');
  const [sortOpen, setSortOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formStars, setFormStars] = useState(5);
  // Estrelas exibidas na folha: começam em 0 e sobem em cascata até a
  // nota tocada, para a folha abrir na hora sem perder a animação.
  const [displayStars, setDisplayStars] = useState(5);
  const [formText, setFormText] = useState('');
  const [formBusy, setFormBusy] = useState(false);
  // Aviso dentro da folha só para erro REAL do POST — sem fechar a
  // folha nem perder o texto. Salvou, a folha fecha na hora.
  const [formNote, setFormNote] = useState<string | null>(null);
  const [replyBusy, setReplyBusy] = useState(false);
  const formBusyRef = useRef(false);
  const replyBusyRef = useRef(false);
  const formDirtyRef = useRef(false);
  const formPresetRef = useRef<number | null>(null);

  // Estado por renderização: carrossel e janela completa nunca se misturam.
  const [menuFor, setMenuFor] = useState<Record<Scope, string | null>>({
    carousel: null, full: null,
  });
  const [replyTo, setReplyTo] = useState<Record<Scope, string | null>>({
    carousel: null, full: null,
  });
  const [replyText, setReplyText] = useState<Record<Scope, string>>({
    carousel: '', full: '',
  });
  const [editReplyId, setEditReplyId] = useState<Record<Scope, string | null>>({
    carousel: null, full: null,
  });
  const [expanded, setExpanded] = useState<Record<Scope, Record<string, boolean>>>({
    carousel: {}, full: {},
  });

  // Votos otimistas: a tela muda no toque; o servidor confirma atrás.
  const [voteOverrides, setVoteOverrides] = useState<Record<string, VoteOverride>>({});
  const voteChainRef = useRef<Record<string, Promise<void>>>({});
  const voteSeqRef = useRef<Record<string, number>>({});
  const [voteTick, setVoteTick] = useState(0);

  // Apagar animado: encolhe/desvanece já, mas só some de verdade
  // depois que o servidor confirma; se falhar, reabre e avisa.
  const [deletingReview, setDeletingReview] = useState(false);
  const [deletingReplies, setDeletingReplies] = useState<string[]>([]);

  // Ação interrompida pelo login: retomada sozinha após entrar.
  const pendingRef = useRef<PendingAction | null>(null);

  // Reconciliação silenciosa pós-POST (v1.0.7): a folha fecha
  // confiando na resposta do POST e leituras frescas em intervalos
  // crescentes só servem para limpar o pendente quando o servidor
  // já devolver a avaliação. Sem aviso nenhum para o usuário.
  const reconcileTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const reconcileSeqRef = useRef(0);
  const reloadRef = useRef(reload);
  useEffect(() => { reloadRef.current = reload; }, [reload]);
  useEffect(
    () => () => {
      reconcileSeqRef.current += 1;
      reconcileTimersRef.current.forEach(clearTimeout);
      reconcileTimersRef.current = [];
    },
    [],
  );

  const scheduleReconcile = useCallback(() => {
    const seq = reconcileSeqRef.current + 1;
    reconcileSeqRef.current = seq;
    reconcileTimersRef.current.forEach(clearTimeout);
    reconcileTimersRef.current = [];
    for (const delay of [2000, 5000, 15000, 45000]) {
      const timer = setTimeout(() => {
        if (reconcileSeqRef.current !== seq) return;
        void reloadRef
          .current({ fresh: true })
          .then((result) => {
            // Servidor confirmou: para de reconciliar.
            if (result?.mineConfirmed && reconcileSeqRef.current === seq) {
              reconcileSeqRef.current += 1;
              reconcileTimersRef.current.forEach(clearTimeout);
              reconcileTimersRef.current = [];
            }
          })
          .catch(() => {});
      }, delay);
      reconcileTimersRef.current.push(timer);
    }
  }, []);

  const baseReviews = stats?.reviews ?? [];
  const reviews = useMemo(
    () =>
      baseReviews.map((r) => {
        const o = voteOverrides[r.id];
        return o
          ? { ...r, myVote: o.myVote, helpfulUp: o.up, helpfulDown: o.down }
          : r;
      }),
    [baseReviews, voteOverrides],
  );
  const mine = reviews.find((r) => r.mine) ?? null;
  const dist = useMemo(() => {
    const d = [0, 0, 0, 0, 0];
    for (const r of reviews) if (r.stars >= 1 && r.stars <= 5) d[r.stars - 1]++;
    return d;
  }, [reviews]);

  // Override de voto some quando o servidor já reflete o voto e não há
  // envio em andamento para aquela avaliação.
  useEffect(() => {
    setVoteOverrides((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const r of baseReviews) {
        const o = next[r.id];
        if (o && o.myVote === r.myVote && !voteChainRef.current[r.id]) {
          delete next[r.id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseReviews, voteTick]);

  const byRelevance = useCallback(
    (list: Review[]) =>
      [...list].sort(
        (a, b) =>
          b.helpfulUp - b.helpfulDown - (a.helpfulUp - a.helpfulDown) ||
          b.createdAt.localeCompare(a.createdAt),
      ),
    [],
  );
  // Carrossel: todas, mais relevantes primeiro (filtro é da janela completa).
  const carouselReviews = useMemo(() => byRelevance(reviews), [reviews, byRelevance]);
  const visible = useMemo(() => {
    let list = [...reviews];
    if (filter === 'positive') list = list.filter((r) => r.stars >= 4);
    else if (filter === 'negative') list = list.filter((r) => r.stars <= 2);
    else if (typeof filter === 'number') list = list.filter((r) => r.stars === filter);
    if (sort === 'recent') list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    else if (sort === 'oldest') list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    else list = byRelevance(list);
    return list;
  }, [reviews, filter, sort, byRelevance]);

  /* ---------------- Janela completa (deslize lateral) ---------------- */
  const [fullMounted, setFullMounted] = useState(false);
  const fullX = useState(() => new Animated.Value(SCREEN_W))[0];
  const fullOpenRef = useRef(false);
  const openFull = useCallback(() => {
    fullOpenRef.current = true;
    setFullMounted(true);
    fullX.setValue(isReducedMotion() ? 0 : SCREEN_W);
    Animated.timing(fullX, {
      toValue: 0, duration: isReducedMotion() ? 0 : 320,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start();
  }, [fullX, SCREEN_W]);
  const closeFull = useCallback(() => {
    if (!fullOpenRef.current) return;
    fullOpenRef.current = false;
    Animated.timing(fullX, {
      toValue: SCREEN_W, duration: isReducedMotion() ? 0 : 270,
      easing: Easing.in(Easing.cubic), useNativeDriver: true,
    }).start(({ finished }) => { if (finished) setFullMounted(false); });
  }, [fullX, SCREEN_W]);

  // Voltar do Android fecha a janela completa antes da página do app
  // (a página atrás continua montada, na mesma rolagem).
  useEffect(() => {
    registerBack?.(() => {
      if (fullOpenRef.current) { closeFull(); return true; }
      return false;
    });
    return () => registerBack?.(null);
  }, [registerBack, closeFull]);

  /* ---------------- Formulário de avaliação ---------------- */
  const closeForm = useCallback(() => {
    setFormOpen(false);
    setFormNote(null);
    onFormClose?.();
  }, [onFormClose]);

  const openForm = useCallback(
    (presetStars?: number | null) => {
      if (!user) {
        // Sem login: guarda o pedido (com a nota tocada) e retoma
        // sozinho depois de entrar — antes o pedido se perdia e a
        // estrela "não funcionava de primeira".
        pendingRef.current = { kind: 'form', stars: presetStars ?? null, at: Date.now() };
        onFormClose?.();
        onRequireLogin();
        return;
      }
      formPresetRef.current = presetStars ?? null;
      formDirtyRef.current = false;
      setFormNote(null);
      const stars = presetStars ?? mine?.stars ?? 5;
      setFormStars(stars);
      setDisplayStars(0);
      setFormText(mine?.text ?? '');
      setFormOpen(true);
    },
    [user, mine, onRequireLogin, onFormClose],
  );

  // Cascata das estrelas dentro da folha, logo ao abrir.
  useEffect(() => {
    if (!formOpen) return;
    const t = setTimeout(
      () => setDisplayStars(formStars),
      isReducedMotion() ? 0 : 90,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formOpen]);

  // Se as estatísticas chegarem depois de a folha abrir (minha
  // avaliação ainda desconhecida) e nada foi digitado, sincroniza —
  // nunca apaga o texto existente ao salvar.
  useEffect(() => {
    if (!formOpen || formDirtyRef.current || !mine) return;
    setFormText(mine.text ?? '');
    if (formPresetRef.current === null) {
      setFormStars(mine.stars);
      setDisplayStars(mine.stars);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats, formOpen]);

  // Estrelas do topo / "Escreva uma resenha": abre o mesmo formulário.
  const lastNonce = useRef(0);
  useEffect(() => {
    if (!formRequest || formRequest.nonce === lastNonce.current) return;
    lastNonce.current = formRequest.nonce;
    openForm(formRequest.stars);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formRequest?.nonce]);

  async function submitReview() {
    if (formBusyRef.current) return;
    if (!user) {
      pendingRef.current = { kind: 'submitReview', at: Date.now() };
      onRequireLogin();
      return;
    }
    formBusyRef.current = true;
    setFormBusy(true);
    setFormNote(null);
    try {
      const { review } = await postReview(
        app.id, formStars, formText.trim().slice(0, 500),
      );
      // Salvou de verdade: o POST só responde depois da escrita
      // aceita, então a folha FECHA confiando nele — sem esperar a
      // lista confirmar. A avaliação entra na tela já, a partir
      // dessa resposta (otimista confirmado, mesclada sobre
      // leituras ainda velhas do KV/cache), e a reconciliação em
      // segundo plano (2/5/15/45s, leituras frescas) só limpa o
      // pendente quando o servidor devolver a avaliação. Era a
      // espera pela confirmação da lista (janela curta demais para
      // a consistência eventual do KV) que mostrava o aviso
      // vermelho falso mesmo salvando.
      onConfirmedReview(review);
      closeForm();
      scheduleReconcile();
    } catch (e) {
      if (isLoginError(e)) {
        // Sessão venceu: mantém a folha com o texto e retoma o envio
        // sozinho depois do login.
        pendingRef.current = { kind: 'submitReview', at: Date.now() };
        onRequireLogin();
      } else {
        // Falhou de verdade: avisa sem fechar a folha nem perder o texto.
        setFormNote(friendlyApiError(e));
      }
    } finally {
      formBusyRef.current = false;
      setFormBusy(false);
    }
  }

  async function confirmDeleteReview() {
    const ok = await showConfirm({
      title: 'Apagar sua avaliação?',
      message: 'Ela some da loja, junto com respostas e votos ligados a ela.',
      cancelLabel: 'Cancelar',
      confirmLabel: 'Apagar',
      destructive: true,
      icon: 'trash',
    });
    if (ok) void doDeleteReview();
  }

  async function doDeleteReview() {
    if (formOpen) closeForm();
    setMenuFor({ carousel: null, full: null });
    setDeletingReview(true);
    try {
      // Animação e servidor em paralelo: o card encolhe já, mas só
      // sai da lista depois da confirmação do servidor.
      const [, result] = await Promise.all([
        wait(360),
        deleteReview(app.id),
      ]);
      // Some da tela já a partir da confirmação e não ressuscita se
      // a releitura ainda vier velha (cache/KV). O resumo de notas
      // não some: os valores descem animados até zerar e o card
      // "Ver todas as avaliações" continua no carrossel — sem
      // LayoutAnimation aqui, que brigaria com essas animações e
      // faria a tela saltar.
      onDeletedReview(result.id);
      setDeletingReview(false);
      void reload({ fresh: true }).catch(() => {});
    } catch (e) {
      setDeletingReview(false); // reabre do mesmo jeito
      void showInfo('Avaliação', friendlyApiError(e));
    }
  }

  /* ---------------- Votos e respostas ---------------- */
  function vote(r: Review, v: 'up' | 'down') {
    if (!user) {
      pendingRef.current = { kind: 'vote', reviewId: r.id, vote: v, at: Date.now() };
      onRequireLogin();
      return;
    }
    const nextVote = r.myVote === v ? null : v;
    const up = Math.max(
      0,
      r.helpfulUp + (nextVote === 'up' ? 1 : 0) - (r.myVote === 'up' ? 1 : 0),
    );
    const down = Math.max(
      0,
      r.helpfulDown + (nextVote === 'down' ? 1 : 0) - (r.myVote === 'down' ? 1 : 0),
    );
    // Resposta imediata: mão preenchida e contagem mudam no toque.
    setVoteOverrides((prev) => ({ ...prev, [r.id]: { myVote: nextVote, up, down } }));
    const seq = (voteSeqRef.current[r.id] ?? 0) + 1;
    voteSeqRef.current[r.id] = seq;
    // Envios da mesma avaliação em fila, na ordem dos toques.
    const prevChain = voteChainRef.current[r.id] ?? Promise.resolve();
    const chain = prevChain.then(async () => {
      try {
        await postVote(app.id, r.id, nextVote);
        if (voteSeqRef.current[r.id] === seq) void reload().catch(() => {});
      } catch (e) {
        if (voteSeqRef.current[r.id] === seq) {
          // Falhou: volta ao estado do servidor e avisa.
          setVoteOverrides((prev) => {
            const next = { ...prev };
            delete next[r.id];
            return next;
          });
          void showInfo('Voto', friendlyApiError(e));
        }
      } finally {
        if (voteSeqRef.current[r.id] === seq) {
          delete voteChainRef.current[r.id];
          setVoteTick((t) => t + 1);
        }
      }
    });
    voteChainRef.current[r.id] = chain;
  }

  function startReply(scope: Scope, r: Review) {
    if (!user) {
      pendingRef.current = { kind: 'replyOpen', scope, reviewId: r.id, at: Date.now() };
      onRequireLogin();
      return;
    }
    animateLayout();
    setMenuFor((m) => ({ ...m, [scope]: null }));
    setReplyTo((m) => ({ ...m, [scope]: m[scope] === r.id && !editReplyId[scope] ? null : r.id }));
    setEditReplyId((m) => ({ ...m, [scope]: null }));
    setReplyText((m) => ({ ...m, [scope]: '' }));
  }

  async function submitReply(scope: Scope, r: Review) {
    const text = replyText[scope].trim().slice(0, 500);
    if (!text || replyBusyRef.current) return;
    if (!user) {
      pendingRef.current = { kind: 'replySubmit', scope, reviewId: r.id, at: Date.now() };
      onRequireLogin();
      return;
    }
    replyBusyRef.current = true;
    setReplyBusy(true);
    try {
      await postReply(app.id, r.id, text, editReplyId[scope] ?? undefined);
      setReplyTo((m) => ({ ...m, [scope]: null }));
      setReplyText((m) => ({ ...m, [scope]: '' }));
      setEditReplyId((m) => ({ ...m, [scope]: null }));
      setExpanded((m) => ({ ...m, [scope]: { ...m[scope], [r.id]: true } }));
      await reload().catch(() => {});
    } catch (e) {
      if (isLoginError(e)) {
        pendingRef.current = { kind: 'replySubmit', scope, reviewId: r.id, at: Date.now() };
        onRequireLogin();
      } else {
        void showInfo('Comentário', friendlyApiError(e));
      }
    } finally {
      replyBusyRef.current = false;
      setReplyBusy(false);
    }
  }

  async function confirmDeleteReply(replyId: string) {
    const ok = await showConfirm({
      title: 'Apagar seu comentário?',
      message: 'Ele some desta conversa.',
      cancelLabel: 'Cancelar',
      confirmLabel: 'Apagar',
      destructive: true,
      icon: 'trash',
    });
    if (ok) void doDeleteReply(replyId);
  }

  async function doDeleteReply(replyId: string) {
    setDeletingReplies((ids) => [...ids, replyId]);
    try {
      await Promise.all([wait(360), deleteReply(app.id, replyId)]);
      await reload().catch(() => {});
      setDeletingReplies((ids) => ids.filter((id) => id !== replyId));
    } catch (e) {
      setDeletingReplies((ids) => ids.filter((id) => id !== replyId));
      void showInfo('Comentário', friendlyApiError(e));
    }
  }

  /* -------- Retoma a ação interrompida assim que o login entra -------- */
  useEffect(() => {
    if (!user) return;
    const pending = pendingRef.current;
    if (!pending) return;
    pendingRef.current = null;
    if (Date.now() - pending.at > PENDING_TTL_MS) return;
    if (pending.kind === 'form') {
      openForm(pending.stars);
    } else if (pending.kind === 'submitReview') {
      void submitReview();
    } else if (pending.kind === 'vote') {
      const r = reviews.find((x) => x.id === pending.reviewId);
      if (r) vote(r, pending.vote);
    } else {
      const r = reviews.find((x) => x.id === pending.reviewId);
      if (!r) return;
      if (pending.kind === 'replyOpen') startReply(pending.scope, r);
      else void submitReply(pending.scope, r);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const filterLabel = FILTERS.find((f) => f.key === filter)?.label ?? 'Todos';
  const sortLabel = SORTS.find((s) => s.key === sort)?.label ?? 'Mais relevantes';
  const cardW = Math.min(360, SCREEN_W - 64);
  const cardGap = 12;

  /* ---------------- Peças por renderização (scope) ---------------- */

  function renderMenu(scope: Scope, r: Review) {
    const open = menuFor[scope] === r.id;
    return (
      <AnimatedCollapse open={open}>
        <View style={styles.menuCard}>
          <Pressable style={styles.menuItem} onPress={() => startReply(scope, r)}>
            <Text style={styles.menuTxt}>Responder</Text>
          </Pressable>
          {r.mine ? (
            <>
              <Pressable
                style={styles.menuItem}
                onPress={() => {
                  setMenuFor((m) => ({ ...m, [scope]: null }));
                  openForm(r.stars);
                }}
              >
                <Text style={styles.menuTxt}>Editar minha avaliação</Text>
              </Pressable>
              <Pressable
                style={styles.menuItem}
                onPress={() => {
                  setMenuFor((m) => ({ ...m, [scope]: null }));
                  void confirmDeleteReview();
                }}
              >
                <Text style={[styles.menuTxt, { color: C.danger }]}>Apagar minha avaliação</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      </AnimatedCollapse>
    );
  }

  function renderReplies(scope: Scope, r: Review) {
    return (
      <>
        {r.replies.length > 0 ? (
          <Pressable
            onPress={() => {
              animateLayout();
              setExpanded((m) => ({
                ...m,
                [scope]: { ...m[scope], [r.id]: !m[scope][r.id] },
              }));
            }}
            hitSlop={6}
          >
            <Text style={styles.replyLink}>
              {expanded[scope][r.id] ? 'Ocultar' : 'Ver'} {r.replies.length} resposta
              {r.replies.length > 1 ? 's' : ''}
            </Text>
          </Pressable>
        ) : null}

        {expanded[scope][r.id] &&
          r.replies.map((rp) => (
            <CollapseOut
              key={`${scope}-reply-${rp.id}`}
              active={deletingReplies.includes(rp.id)}
            >
              <View style={styles.reply}>
                <Avatar name={rp.name} photo={rp.photo} size={30} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rName}>
                    {rp.name}{rp.mine ? ' (você)' : ''}{' '}
                    <Text style={styles.rDate}>
                      {fmtDateShort(rp.createdAt)}{rp.edited ? ' · editado' : ''}
                    </Text>
                  </Text>
                  <Text style={styles.rText}>{rp.text}</Text>
                  {rp.mine ? (
                    <View style={{ flexDirection: 'row', gap: 18, marginTop: 2 }}>
                      <Pressable
                        onPress={() => {
                          animateLayout();
                          setReplyTo((m) => ({ ...m, [scope]: r.id }));
                          setEditReplyId((m) => ({ ...m, [scope]: rp.id }));
                          setReplyText((m) => ({ ...m, [scope]: rp.text }));
                        }}
                        hitSlop={6}
                      >
                        <Text style={styles.replyLink}>Editar</Text>
                      </Pressable>
                      <Pressable onPress={() => void confirmDeleteReply(rp.id)} hitSlop={6}>
                        <Text style={[styles.replyLink, { color: C.danger }]}>Apagar</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              </View>
            </CollapseOut>
          ))}

        {replyTo[scope] === r.id ? (
          <View style={styles.replyBox}>
            <TextInput
              value={replyText[scope]}
              onChangeText={(t) =>
                setReplyText((m) => ({ ...m, [scope]: t.slice(0, 500) }))
              }
              placeholder={editReplyId[scope] ? 'Editar seu comentário…' : 'Escreva uma resposta…'}
              placeholderTextColor={C.mut}
              multiline
              style={styles.input}
            />
            <View style={styles.replyActions}>
              <Text style={styles.charCount}>{replyText[scope].length}/500</Text>
              <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
                <Pressable
                  onPress={() => {
                    animateLayout();
                    setReplyTo((m) => ({ ...m, [scope]: null }));
                    setEditReplyId((m) => ({ ...m, [scope]: null }));
                  }}
                  hitSlop={6}
                >
                  <Text style={styles.replyLink}>Cancelar</Text>
                </Pressable>
                <Pressable
                  style={[styles.sendBtn, (!replyText[scope].trim() || replyBusy) && { opacity: 0.5 }]}
                  onPress={() => void submitReply(scope, r)}
                >
                  <Text style={styles.sendTxt}>{editReplyId[scope] ? 'Salvar' : 'Enviar'}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}
      </>
    );
  }

  function renderHead(scope: Scope, r: Review, avatarSize: number) {
    const rel = relativeDayLabel(r.createdAt);
    return (
      <>
        <View style={styles.reviewHead}>
          <Avatar name={r.name} photo={r.photo} size={avatarSize} />
          <Text style={[styles.rName, { flex: 1 }]} numberOfLines={1}>
            {r.name}{r.mine ? ' (você)' : ''}
          </Text>
          <Pressable
            onPress={() =>
              setMenuFor((m) => ({ ...m, [scope]: m[scope] === r.id ? null : r.id }))
            }
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`Opções da avaliação de ${r.name}`}
            accessibilityState={{ expanded: menuFor[scope] === r.id }}
            style={styles.dotsBtn}
          >
            <DotsIcon color={C.mut} size={20} />
          </Pressable>
        </View>
        {renderMenu(scope, r)}
        <View style={styles.starsDateRow}>
          <Stars value={r.stars} size={14} />
          <Text style={styles.rDate}>
            {fmtDateShort(r.createdAt)}{r.edited ? ' · editado' : ''}
          </Text>
          {rel ? (
            <View style={styles.relBadge}>
              <Text style={styles.relBadgeTxt}>{rel}</Text>
            </View>
          ) : null}
        </View>
      </>
    );
  }

  function renderCarouselCard(r: Review) {
    return (
      <CollapseOut
        key={`carousel-${r.id}`}
        active={deletingReview && r.mine}
        axis="horizontal"
        fixedWidth={cardW}
        gap={cardGap}
      >
        <View style={[styles.card, { width: cardW }]}>
          {renderHead('carousel', r, 36)}
          {r.text ? (
            <Text style={styles.rText} numberOfLines={5} ellipsizeMode="tail">
              {r.text}
            </Text>
          ) : (
            <Text style={[styles.rText, { color: C.mut }]}>Avaliação sem comentário.</Text>
          )}
          {renderReplies('carousel', r)}
          <View style={{ flex: 1 }} />
          <View style={styles.usefulRow}>
            <Text style={styles.usefulQ}>Você achou esta avaliação útil?</Text>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <ThumbButton
                kind="up"
                count={r.helpfulUp}
                voted={r.myVote === 'up'}
                surface={C.white}
                onPress={() => vote(r, 'up')}
              />
              <ThumbButton
                kind="down"
                count={r.helpfulDown}
                voted={r.myVote === 'down'}
                surface={C.white}
                onPress={() => vote(r, 'down')}
              />
            </View>
          </View>
        </View>
      </CollapseOut>
    );
  }

  function renderFullItem(r: Review) {
    return (
      <CollapseOut key={`full-${r.id}`} active={deletingReview && r.mine}>
        <View style={styles.fullItem}>
          {renderHead('full', r, 40)}
          {r.text ? <Text style={styles.rText}>{r.text}</Text> : null}
          {r.helpfulUp > 0 ? (
            <Text style={styles.helpfulCount}>
              {r.helpfulUp} pessoa{r.helpfulUp > 1 ? 's acharam' : ' achou'} esta avaliação útil
            </Text>
          ) : null}
          <View style={styles.usefulRow}>
            <Text style={styles.usefulQ}>Você achou este comentário útil?</Text>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <ThumbButton
                kind="up"
                count={r.helpfulUp}
                voted={r.myVote === 'up'}
                surface={C.cream}
                onPress={() => vote(r, 'up')}
              />
              <ThumbButton
                kind="down"
                count={r.helpfulDown}
                voted={r.myVote === 'down'}
                surface={C.cream}
                onPress={() => vote(r, 'down')}
              />
            </View>
          </View>
          <Pressable onPress={() => startReply('full', r)} hitSlop={6}>
            <Text style={styles.replyLink}>Responder</Text>
          </Pressable>
          {renderReplies('full', r)}
        </View>
      </CollapseOut>
    );
  }

  return (
    <View>
      <Pressable
        style={styles.headRow}
        onPress={openFull}
        accessibilityRole="button"
        accessibilityLabel="Notas e avaliações — ver todas"
      >
        <Text style={styles.title}>Notas e avaliações</Text>
        <CircleArrow />
      </Pressable>
      <Text style={styles.subtitle}>
        As avaliações são de quem baixou pela i3-Store e pelo site.
      </Text>

      {!stats ? (
        // Carregando: reserva a altura do resumo + carrossel para a
        // página não saltar quando os dados chegarem.
        <View style={{ minHeight: 348, justifyContent: 'center' }}>
          <ActivityIndicator color={C.green} />
        </View>
      ) : (
        <>
          {/* Resumo SEMPRE presente (v1.0.6): sem avaliações ele só
              zera — média 0,0 contando para baixo, estrelas
              esvaziando em cascata, barras descendo e contagens
              zerando — mantendo card/estrutura e a altura. Publicar
              faz os mesmos valores subirem/preencherem. Nada de
              bloco sumindo e a tela saltando ao apagar a última. */}
          <View style={styles.summary}>
            <View style={{ alignItems: 'center', minWidth: 92 }}>
              <AnimatedNumber
                value={stats.ratingCount > 0 ? stats.ratingAvg : 0}
                format={fmtAvg}
                style={styles.avg}
              />
              <Stars
                value={stats.ratingCount > 0 ? stats.ratingAvg : 0}
                size={16}
              />
              <Text style={styles.count}>
                <AnimatedNumber
                  value={stats.ratingCount}
                  format={fmtCount}
                  style={styles.count}
                />
                {' avaliaç'}{stats.ratingCount === 1 ? 'ão' : 'ões'}
              </Text>
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              {[5, 4, 3, 2, 1].map((n, i) => {
                const c = dist[n - 1];
                const pct = stats.ratingCount ? (c / stats.ratingCount) * 100 : 0;
                return (
                  <View key={n} style={styles.distRow}>
                    <Text style={styles.distLabel}>{n}</Text>
                    <DistBar pct={pct} index={i} />
                    <AnimatedNumber
                      value={c}
                      format={fmtCount}
                      style={styles.distCount}
                    />
                  </View>
                );
              })}
            </View>
          </View>

          {/* Carrossel de comentários: encaixe suave espiando o
              próximo. Sem avaliações, fica só o card "Ver todas as
              avaliações" (como na v1.0.5), no mesmo lugar — apagar
              a última encolhe o card dela e este continua aqui. */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            nestedScrollEnabled
            directionalLockEnabled
            disableIntervalMomentum
            decelerationRate="fast"
            keyboardShouldPersistTaps="handled"
            snapToOffsets={[
              ...carouselReviews.map((_, i) => i * (cardW + cardGap)),
              carouselReviews.length * (cardW + cardGap),
            ]}
            style={styles.carousel}
            contentContainerStyle={styles.carouselContent}
          >
            {carouselReviews.map((r) => renderCarouselCard(r))}
            <PressScale
              onPress={openFull}
              accessibilityLabel="Ver todas as avaliações"
              style={
                carouselReviews.length === 0
                  ? [styles.seeAllCard, { width: cardW }]
                  : styles.seeAllCard
              }
            >
              <CircleArrow size={46} />
              <Text style={styles.seeAllTxt}>Ver todas as avaliações</Text>
            </PressScale>
          </ScrollView>
        </>
      )}

      {/* Janela completa de comentários (deslize lateral) */}
      {fullMounted ? (
        <Modal visible transparent animationType="none" onRequestClose={closeFull}>
          <Animated.View
            style={[styles.fullRoot, { transform: [{ translateX: fullX }] }]}
          >
            <ScrollView
              contentContainerStyle={styles.fullContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.fullHead}>
                <BackButton onPress={closeFull} />
                <AppIcon app={app} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.fullName} numberOfLines={1}>
                    {app.name}
                    {stats && stats.ratingCount > 0
                      ? `  ${stats.ratingAvg.toFixed(1).replace('.', ',')} ★`
                      : ''}
                  </Text>
                  <Text style={styles.fullSub}>Notas e avaliações</Text>
                </View>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                nestedScrollEnabled
                directionalLockEnabled
                keyboardShouldPersistTaps="handled"
                style={styles.chipsScroll}
                contentContainerStyle={styles.chipsContent}
              >
                {FILTERS.map((f) => {
                  const on = filter === f.key;
                  return (
                    <PressScale
                      key={String(f.key)}
                      onPress={() => { animateLayout(); setFilter(f.key); }}
                      accessibilityLabel={`Filtrar: ${f.label}`}
                      accessibilityState={{ selected: on }}
                      style={[styles.chip, on && styles.chipOn]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {on ? <CheckIcon color={C.onAccent} size={13} /> : null}
                        <Text style={[styles.chipTxt, on && { color: C.onAccent }]}>{f.label}</Text>
                      </View>
                    </PressScale>
                  );
                })}
              </ScrollView>

              <View style={styles.sortRow}>
                <Text style={styles.filterActive}>{filterLabel}</Text>
                <Pressable
                  style={styles.sortBtn}
                  onPress={() => setSortOpen((o) => !o)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Ordenar: ${sortLabel}`}
                  accessibilityState={{ expanded: sortOpen }}
                >
                  <Text style={styles.sortTxt}>{sortLabel}</Text>
                  <SortIcon color={C.mut} size={17} />
                </Pressable>
              </View>
              <AnimatedCollapse open={sortOpen}>
                <View style={styles.sortCard}>
                  {SORTS.map((s) => {
                    const on = sort === s.key;
                    return (
                      <Pressable
                        key={s.key}
                        style={styles.menuItem}
                        onPress={() => {
                          animateLayout();
                          setSort(s.key);
                          setSortOpen(false);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <View style={{ width: 16, alignItems: 'center' }}>
                            {on ? <CheckIcon color={C.green} size={14} /> : null}
                          </View>
                          <Text style={[styles.menuTxt, on && { color: C.green, fontWeight: '700' }]}>
                            {s.label}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </AnimatedCollapse>

              {!stats ? (
                <ActivityIndicator color={C.green} style={{ marginVertical: 24 }} />
              ) : stats.ratingCount === 0 ? (
                <View style={styles.emptyCard}>
                  <Stars value={0} size={34} />
                  <Text style={styles.emptyTitle}>Nenhuma avaliação por aqui ainda</Text>
                  <Text style={styles.emptyTxt}>
                    Avalie pelas estrelas no topo da página do {app.name} —
                    quando houver avaliações, elas aparecem aqui.
                  </Text>
                </View>
              ) : visible.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>Nada por aqui</Text>
                  <Text style={styles.emptyTxt}>
                    Nenhuma avaliação com o filtro “{filterLabel}”.
                  </Text>
                  <PressScale
                    style={styles.clearFilterBtn}
                    onPress={() => { animateLayout(); setFilter('all'); }}
                  >
                    <Text style={styles.clearFilterTxt}>Ver todas</Text>
                  </PressScale>
                </View>
              ) : (
                visible.map((r) => renderFullItem(r))
              )}
            </ScrollView>
          </Animated.View>
        </Modal>
      ) : null}

      {/* Card de avaliação: sobe suave, estrelas grandes em cascata */}
      <Sheet
        visible={formOpen}
        onClose={closeForm}
        title={mine ? 'Sua avaliação' : `Avaliar ${app.name}`}
        subtitle="Uma avaliação por perfil — dá para editar depois"
      >
        <View style={styles.formHead}>
          <AppIcon app={app} size={52} />
          <View style={{ flex: 1 }}>
            <Text style={styles.formAppName}>{app.name}</Text>
            <Text style={styles.formAppSub}>Gabriel · {app.category}</Text>
          </View>
          <RatingLabel stars={formStars} />
        </View>
        <View style={{ alignItems: 'center', paddingVertical: 14 }}>
          <Stars
            value={displayStars}
            size={44}
            onPick={(n) => {
              formDirtyRef.current = true;
              setFormStars(n);
              setDisplayStars(n);
            }}
          />
        </View>
        <TextInput
          value={formText}
          onChangeText={(t) => {
            formDirtyRef.current = true;
            setFormText(t.slice(0, 500));
          }}
          placeholder="Conte como foi usar (opcional)…"
          placeholderTextColor={C.mut}
          multiline
          style={styles.formInput}
        />
        <Text style={styles.charCountDark}>{formText.length}/500</Text>
        {formNote ? (
          <View style={styles.formNoteCard}>
            <Text style={styles.formNoteTxt}>{formNote}</Text>
          </View>
        ) : null}
        <View style={styles.formActions}>
          <View style={{ flex: 1 }}>
            <PressScale style={styles.cancelBtn} onPress={closeForm}>
              <Text style={styles.cancelTxt}>Cancelar</Text>
            </PressScale>
          </View>
          <View style={{ flex: 1.4 }}>
            <PressScale
              style={[styles.applyBtn, formBusy && { opacity: 0.6 }]}
              onPress={() => void submitReview()}
              disabled={formBusy}
            >
              {formBusy ? (
                <ActivityIndicator color={C.onAccent} />
              ) : (
                <Text style={styles.applyTxt}>{mine ? 'Salvar' : 'Publicar avaliação'}</Text>
              )}
            </PressScale>
          </View>
        </View>
        {mine ? (
          <Pressable onPress={() => void confirmDeleteReview()} style={{ marginTop: 18 }} hitSlop={6}>
            <Text style={styles.deleteTxt}>Apagar minha avaliação</Text>
          </Pressable>
        ) : null}
      </Sheet>
    </View>
  );
}

const makeStyles = (C: Palette, isDark: boolean) => StyleSheet.create({
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 21, fontWeight: '700', color: C.ink },
  subtitle: { color: C.mut, fontSize: 14.5, lineHeight: 20, marginTop: 6 },
  emptyCard: {
    alignItems: 'center', backgroundColor: C.white, borderWidth: 1,
    borderColor: C.lineL, borderRadius: 22, paddingVertical: 26,
    paddingHorizontal: 20, marginTop: 16, gap: 10,
  },
  emptyTitle: { fontSize: 19, fontWeight: '700', color: C.ink },
  emptyTxt: { color: C.mut, fontSize: 15, textAlign: 'center', lineHeight: 21 },
  clearFilterBtn: {
    marginTop: 6, borderWidth: 1.5, borderColor: C.green, borderRadius: 20,
    paddingHorizontal: 22, paddingVertical: 9,
  },
  clearFilterTxt: { color: C.green, fontWeight: '700', fontSize: 14.5 },
  summary: { flexDirection: 'row', gap: 20, marginTop: 16, alignItems: 'center' },
  avg: { fontSize: 52, fontWeight: '800', color: C.ink },
  count: { color: C.mut, fontSize: 13, marginTop: 4 },
  distRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  distLabel: { color: C.mut, fontSize: 13, width: 12, textAlign: 'right' },
  distTrack: { flex: 1, height: 9, borderRadius: 5, backgroundColor: C.softCircle, overflow: 'hidden' },
  distFill: { height: '100%', backgroundColor: C.gold, borderRadius: 5 },
  distCount: { color: C.mut, fontSize: 13, width: 26 },
  carousel: { marginHorizontal: -20, marginTop: 18 },
  carouselContent: {
    gap: 12, paddingHorizontal: 20, paddingVertical: 4, alignItems: 'stretch',
  },
  card: {
    backgroundColor: C.white, borderWidth: 1, borderColor: C.lineL,
    borderRadius: 22, padding: 16, minHeight: 218, flex: 1,
  },
  seeAllCard: {
    width: 156, borderRadius: 22, borderWidth: 1, borderColor: C.lineL,
    backgroundColor: C.greenSoft, alignItems: 'center', justifyContent: 'center',
    gap: 12, padding: 16, minHeight: 218, flex: 1,
  },
  seeAllTxt: {
    color: C.dgreen, fontWeight: '700', fontSize: 15.5, textAlign: 'center', lineHeight: 21,
  },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dotsBtn: {
    width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
  },
  starsDateRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' },
  relBadge: {
    backgroundColor: C.lgold, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2,
  },
  relBadgeTxt: { color: isDark ? C.gold : '#8a5a00', fontSize: 11.5, fontWeight: '700' },
  rName: { color: C.ink, fontWeight: '600', fontSize: 15 },
  rDate: { color: C.mut, fontSize: 12.5, fontWeight: '400' },
  rText: { color: C.ink, fontSize: 15, lineHeight: 21, marginTop: 10 },
  usefulRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 10, marginTop: 14, flexWrap: 'wrap',
  },
  usefulQ: { color: C.mut, fontSize: 13.5, flexShrink: 1 },
  thumbBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 6, paddingVertical: 4,
  },
  thumbCount: { color: C.ink, fontSize: 13.5, fontWeight: '700' },
  helpfulCount: { color: C.mut, fontSize: 13, marginTop: 12 },
  menuCard: {
    backgroundColor: C.creamCard, borderWidth: 1, borderColor: C.lineL, borderRadius: 16,
    paddingVertical: 6, marginTop: 10,
  },
  menuItem: { paddingHorizontal: 16, paddingVertical: 11 },
  menuTxt: { color: C.ink, fontSize: 14.5, fontWeight: '600' },
  replyLink: { color: C.green, fontWeight: '600', fontSize: 14, marginTop: 10 },
  reply: { flexDirection: 'row', gap: 10, marginTop: 14, marginLeft: 22 },
  replyBox: { marginTop: 14, marginLeft: 22 },
  input: {
    backgroundColor: C.white, borderWidth: 1, borderColor: C.lineL, borderRadius: 14,
    padding: 12, minHeight: 64, fontSize: 15, color: C.ink, textAlignVertical: 'top',
  },
  replyActions: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  charCount: { color: C.mut, fontSize: 12, marginTop: 6 },
  sendBtn: {
    backgroundColor: C.green, borderRadius: 18, paddingHorizontal: 18,
    paddingVertical: 8, marginTop: 6,
  },
  sendTxt: { color: C.onAccent, fontWeight: '700' },
  fullRoot: {
    flex: 1, backgroundColor: C.cream, elevation: 12,
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 24,
    shadowOffset: { width: -6, height: 0 },
  },
  fullContent: { paddingHorizontal: 20, paddingTop: 48, paddingBottom: 48 },
  fullHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  fullName: { color: C.ink, fontSize: 19, fontWeight: '700' },
  fullSub: { color: C.mut, fontSize: 14, marginTop: 2 },
  chipsScroll: { marginHorizontal: -20, marginTop: 20 },
  chipsContent: { gap: 8, paddingHorizontal: 20, paddingVertical: 2 },
  chip: {
    borderWidth: 1, borderColor: C.lineL, borderRadius: 18,
    paddingHorizontal: 16, paddingVertical: 9, backgroundColor: C.white,
  },
  chipOn: { backgroundColor: C.green, borderColor: C.green },
  chipTxt: { fontSize: 14, fontWeight: '600', color: C.ink },
  sortRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginTop: 20, marginBottom: 4,
  },
  filterActive: { color: C.ink, fontSize: 16, fontWeight: '700' },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  sortTxt: { color: C.mut, fontSize: 14.5, fontWeight: '600' },
  sortCard: {
    backgroundColor: C.white, borderWidth: 1, borderColor: C.lineL,
    borderRadius: 16, paddingVertical: 6, marginTop: 8,
  },
  fullItem: { borderTopWidth: 1, borderTopColor: C.lineL, paddingVertical: 18, marginTop: 8 },
  formHead: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4 },
  formAppName: { color: C.ink, fontSize: 18, fontWeight: '700' },
  formAppSub: { color: C.mut, fontSize: 13.5, marginTop: 2 },
  ratingPill: {
    backgroundColor: C.lgold, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 7,
  },
  ratingPillTxt: { color: isDark ? C.gold : '#8a5a00', fontWeight: '800', fontSize: 14 },
  formInput: {
    backgroundColor: C.cream, borderWidth: 1, borderColor: C.lineL, borderRadius: 16,
    padding: 14, minHeight: 104, fontSize: 15.5, color: C.ink, textAlignVertical: 'top',
  },
  charCountDark: { color: C.mut, fontSize: 12.5, marginTop: 8, textAlign: 'right' },
  formNoteCard: {
    backgroundColor: C.lgold, borderWidth: 1, borderColor: C.gold,
    borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, marginTop: 12,
  },
  formNoteTxt: {
    color: isDark ? C.gold : '#7a5200', fontSize: 14.5, lineHeight: 20,
    fontWeight: '600',
  },
  formActions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  cancelBtn: {
    height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: C.lineL,
    alignItems: 'center', justifyContent: 'center', backgroundColor: C.white,
  },
  cancelTxt: { color: C.mut, fontWeight: '700', fontSize: 15.5 },
  applyBtn: {
    height: 52, borderRadius: 26, backgroundColor: C.green,
    alignItems: 'center', justifyContent: 'center',
  },
  applyTxt: { color: C.onAccent, fontWeight: '700', fontSize: 16 },
  deleteTxt: { color: C.danger, fontWeight: '700', fontSize: 15, textAlign: 'center' },
});
