// Configurações e Personalização da i3-Store (v1.0.4): sol/lua discreto
// que troca claro/escuro animando, engrenagem que abre as Configurações e
// a página de Personalização (aparência, plano de fundo e animações de
// tela), tudo com entrada escalonada suave e ícones desenhados com Views.
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated, Dimensions, Easing, Image, Pressable, ScrollView, StyleSheet,
  Text, View,
} from 'react-native';
import {
  ArrowIcon, CheckIcon, PressScale, animateLayout, isReducedMotion,
} from './components';
import {
  BG_PRESETS, THEMES, autoTheme, themeDef, useTheme,
  type BgChoice, type FxKind, type Palette, type ThemeId,
} from './theme';

/* ---------- entrada escalonada suave ---------- */

export function Enter({ index = 0, children }: {
  index?: number; children: React.ReactNode;
}) {
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: isReducedMotion() ? 0 : 420,
      delay: isReducedMotion() ? 0 : index * 75,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [anim, index]);
  return (
    <Animated.View
      style={{
        opacity: anim,
        transform: [{
          translateY: anim.interpolate({
            inputRange: [0, 1], outputRange: [18, 0],
          }),
        }],
      }}
    >
      {children}
    </Animated.View>
  );
}

/* ---------- fundo do app inteiro (foto/preset + véu do tema) ---------- */

function hexToRgba(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** Gradiente desenhado com faixas de Views (sem biblioteca de gradiente). */
export function GradientBands({ colors }: { colors: string[] }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      {colors.map((color, i) => (
        <View
          key={i}
          style={{
            position: 'absolute', left: 0, right: 0,
            top: `${(i / colors.length) * 100}%`,
            height: `${100 / colors.length + 18}%`,
            backgroundColor: color,
            opacity: i === 0 ? 1 : 0.82,
            borderBottomLeftRadius: 60, borderBottomRightRadius: 60,
          }}
        />
      ))}
    </View>
  );
}

/** Fundo escolhido atrás de tudo, com véu da cor do tema por cima. */
export function AppBackground() {
  const { C, isDark, prefs } = useTheme();
  const bg = prefs.bg;
  if (bg.kind === 'theme') return null;
  const preset = bg.kind === 'preset'
    ? BG_PRESETS.find((p) => p.id === bg.id)
    : undefined;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {bg.kind === 'photo' ? (
        <Image
          source={{ uri: bg.uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      ) : preset ? (
        <GradientBands colors={isDark ? preset.dark : preset.light} />
      ) : null}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: hexToRgba(C.cream, prefs.veilStrength) },
        ]}
      />
    </View>
  );
}

/* ---------- sol/lua pequeno e discreto ---------- */

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Sol no modo claro; ao tocar, os raios encolhem girando e uma sombra
 * desliza sobre o círculo virando lua crescente (e o contrário no escuro).
 * Ícone de ~20px, área de toque de 40px, sem círculo de fundo chamativo.
 */
export function SunMoonToggle({ surface }: { surface?: string }) {
  const { C, isDark, toggleMode } = useTheme();
  const [t] = useState(() => new Animated.Value(isDark ? 1 : 0));
  useEffect(() => {
    Animated.timing(t, {
      toValue: isDark ? 1 : 0,
      duration: isReducedMotion() ? 0 : 480,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [isDark, t]);
  const size = 20;
  const core = 11;
  return (
    <Pressable
      onPress={toggleMode}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={isDark ? 'Usar modo claro' : 'Usar modo escuro'}
      style={{
        width: 40, height: 40, alignItems: 'center', justifyContent: 'center',
      }}
    >
      <Animated.View
        style={{
          width: size, height: size, alignItems: 'center', justifyContent: 'center',
          transform: [{
            rotate: t.interpolate({
              inputRange: [0, 1], outputRange: ['0deg', '40deg'],
            }),
          }],
        }}
      >
        {RAY_ANGLES.map((deg) => (
          <Animated.View
            key={deg}
            style={{
              position: 'absolute', width: 2, height: 3.6, borderRadius: 1,
              backgroundColor: C.gold,
              opacity: t.interpolate({ inputRange: [0, 0.7], outputRange: [1, 0] }),
              transform: [
                { rotate: `${deg}deg` },
                { translateY: -8.4 },
                {
                  scaleY: t.interpolate({
                    inputRange: [0, 1], outputRange: [1, 0.1],
                  }),
                },
              ],
            }}
          />
        ))}
        <Animated.View
          style={{
            width: core, height: core, borderRadius: core / 2,
            backgroundColor: C.gold, overflow: 'hidden',
            transform: [{
              scale: t.interpolate({
                inputRange: [0, 1], outputRange: [1, 1.35],
              }),
            }],
          }}
        >
          {/* Sombra que recorta o círculo e forma a lua crescente. */}
          <Animated.View
            style={{
              position: 'absolute', width: core * 0.92, height: core * 0.92,
              borderRadius: core / 2, top: -core * 0.14,
              backgroundColor: surface ?? C.white,
              opacity: t,
              transform: [{
                translateX: t.interpolate({
                  inputRange: [0, 1], outputRange: [core, core * 0.38],
                }),
              }],
            }}
          />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/** Engrenagem pequena e discreta, desenhada com Views. */
export function GearButton({ onPress }: { onPress: () => void }) {
  const { C } = useTheme();
  const size = 20;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel="Configurações"
      style={{
        width: 40, height: 40, alignItems: 'center', justifyContent: 'center',
      }}
    >
      <View style={{
        width: size, height: size, alignItems: 'center', justifyContent: 'center',
      }}>
        {RAY_ANGLES.map((deg) => (
          <View
            key={deg}
            style={{
              position: 'absolute', width: 3.4, height: 5, borderRadius: 1.4,
              backgroundColor: C.mut,
              transform: [{ rotate: `${deg}deg` }, { translateY: -7.6 }],
            }}
          />
        ))}
        <View style={{
          width: 13.5, height: 13.5, borderRadius: 7,
          backgroundColor: C.mut, alignItems: 'center', justifyContent: 'center',
        }}>
          <View style={{
            width: 5.6, height: 5.6, borderRadius: 3,
            backgroundColor: C.white,
          }} />
        </View>
      </View>
    </Pressable>
  );
}

/* ---------- peças comuns das páginas ---------- */

function PageHeader({ title, onBack }: { title: string; onBack: () => void }) {
  const { C } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <View style={styles.pageHeader}>
      <PressScale
        onPress={onBack}
        accessibilityLabel="Voltar"
        style={styles.backBtn}
      >
        <ArrowIcon color={C.dgreen} size={19} direction="left" />
      </PressScale>
      <Text style={styles.pageTitle}>{title}</Text>
    </View>
  );
}

/** Paleta desenhada: círculo com pontinhos de cor. */
function PaletteIcon({ size = 30 }: { size?: number }) {
  const { C } = useTheme();
  const dots = [
    { x: 0.3, y: 0.26, color: C.gold },
    { x: 0.62, y: 0.2, color: C.green },
    { x: 0.78, y: 0.46, color: C.danger },
    { x: 0.34, y: 0.58, color: C.dgreen },
  ];
  return (
    <View style={{
      width: size, height: size, borderRadius: size / 2,
      backgroundColor: C.greenSoft,
    }}>
      {dots.map((d, i) => (
        <View
          key={i}
          style={{
            position: 'absolute', width: size * 0.2, height: size * 0.2,
            borderRadius: size * 0.1, backgroundColor: d.color,
            left: size * d.x, top: size * d.y,
          }}
        />
      ))}
      <View style={{
        position: 'absolute', width: size * 0.3, height: size * 0.3,
        borderRadius: size * 0.15, backgroundColor: C.white,
        right: size * 0.08, bottom: size * 0.06,
      }} />
    </View>
  );
}

const FX_LABEL: Record<FxKind, string> = {
  none: 'nenhuma', snow: 'neve caindo', sparkles: 'brilhos flutuando',
  confetti: 'confetes caindo', petals: 'pétalas caindo',
  leaves: 'folhas caindo', rain: 'chuva fina', stars: 'estrelas cintilando',
};

function bgLabel(bg: BgChoice): string {
  if (bg.kind === 'photo') return 'foto da galeria';
  if (bg.kind === 'preset') {
    return BG_PRESETS.find((p) => p.id === bg.id)?.name ?? 'fundo predefinido';
  }
  return 'fundo do tema';
}

/* ---------- página Configurações ---------- */

export function SettingsScreen({ onBack, onOpenPersonalization }: {
  onBack: () => void;
  onOpenPersonalization: () => void;
}) {
  const { C, isDark, themeName, prefs } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <ScrollView
      contentContainerStyle={styles.pageContent}
      showsVerticalScrollIndicator={false}
    >
      <Enter index={0}>
        <PageHeader title="Configurações" onBack={onBack} />
      </Enter>
      {/* Estrutura pronta para futuras funções: cada função vira um card
          aqui, na mesma lista. Por ora só Personalização, sem função falsa. */}
      <Enter index={1}>
        <PressScale
          style={styles.settingsCard}
          onPress={onOpenPersonalization}
          accessibilityLabel="Personalização"
        >
          <View style={styles.settingsIconWrap}>
            <PaletteIcon size={44} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Personalização</Text>
            <Text style={styles.cardSub}>
              Tema {themeName} · modo {isDark ? 'escuro' : 'claro'} ·{' '}
              {bgLabel(prefs.bg)}
            </Text>
            <Text style={styles.cardSub}>
              Aparência, plano de fundo e animações de tela do seu jeito.
            </Text>
          </View>
          <ArrowIcon color={C.mut} size={20} direction="right" />
        </PressScale>
      </Enter>
    </ScrollView>
  );
}

/* ---------- página Personalização ---------- */

// Bases clara/escura (mesmas de theme.ts) só para montar as miniaturas
// dos temas com as cores reais de cada um.
const BASE_LIGHT = { cream: '#f7f4ec', white: '#ffffff', green: '#0b6b4a', gold: '#d99a06' };
const BASE_DARK = { cream: '#121614', white: '#1e2421', green: '#2ea97c', gold: '#e8b33c' };

function ThemeMiniature({ themeId, dark }: { themeId: ThemeId; dark: boolean }) {
  const def = themeDef(themeId);
  const base = dark ? BASE_DARK : BASE_LIGHT;
  const part = dark ? def.dark : def.light;
  const cream = part.cream ?? base.cream;
  const white = part.white ?? base.white;
  const green = part.green ?? base.green;
  const gold = part.gold ?? base.gold;
  return (
    <View style={{
      width: 44, height: 34, borderRadius: 9, backgroundColor: cream,
      borderWidth: 1, borderColor: 'rgba(127,127,127,0.35)',
      padding: 5, justifyContent: 'space-between', overflow: 'hidden',
    }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <View style={{
          width: 9, height: 9, borderRadius: 3, backgroundColor: green,
        }} />
        <View style={{
          flex: 1, height: 4, borderRadius: 2, backgroundColor: white,
          borderWidth: 0.5, borderColor: 'rgba(127,127,127,0.3)',
        }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
        <View style={{
          width: 16, height: 7, borderRadius: 4, backgroundColor: green,
        }} />
        <View style={{
          width: 7, height: 7, borderRadius: 4, backgroundColor: gold,
        }} />
      </View>
    </View>
  );
}

function SelectedMark() {
  const { C } = useTheme();
  return (
    <View style={{
      width: 26, height: 26, borderRadius: 13, backgroundColor: C.green,
      alignItems: 'center', justifyContent: 'center',
    }}>
      <CheckIcon color={C.onAccent} size={14} />
    </View>
  );
}

function SectionCard({ title, children }: {
  title: string; children: React.ReactNode;
}) {
  const { C } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Toggle({ value, onChange, label }: {
  value: boolean; onChange: (v: boolean) => void; label: string;
}) {
  const { C } = useTheme();
  const [t] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    Animated.timing(t, {
      toValue: value ? 1 : 0,
      duration: isReducedMotion() ? 0 : 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [value, t]);
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      hitSlop={8}
      style={{
        width: 54, height: 32, borderRadius: 16, justifyContent: 'center',
        backgroundColor: value ? C.green : C.lineL, paddingHorizontal: 3,
      }}
    >
      <Animated.View
        style={{
          width: 26, height: 26, borderRadius: 13, backgroundColor: '#ffffff',
          transform: [{
            translateX: t.interpolate({
              inputRange: [0, 1], outputRange: [0, 22],
            }),
          }],
        }}
      />
    </Pressable>
  );
}

const BG_TILE_W =
  (Dimensions.get('window').width - 36 - 36 - 24) / 3;

const VEIL_OPTIONS: { label: string; value: number }[] = [
  { label: 'Leve', value: 0.55 },
  { label: 'Médio', value: 0.72 },
  { label: 'Forte', value: 0.86 },
];

export function PersonalizationScreen({ onBack }: { onBack: () => void }) {
  const {
    C, isDark, mode, themeId, themeName, fx, prefs,
    setMode, setThemeChoice, setBg, setVeilStrength, setFxEnabled,
  } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const autoId = autoTheme();
  const autoName = themeDef(autoId).name;

  const pickPhoto = async () => {
    setPhotoNote(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setPhotoNote(
          'Sem acesso às fotos não dá para escolher. Se mudar de ideia, ' +
          'é só tocar de novo e permitir — nada muda sem a sua permissão.',
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      // Copia para os documentos do app: a foto continua valendo mesmo
      // se o original sair da galeria.
      let uri = asset.uri;
      if (FileSystem.documentDirectory) {
        const extMatch = /\.(\w{3,4})(\?|$)/.exec(asset.uri);
        const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
        const dest = `${FileSystem.documentDirectory}fundo-${Date.now()}.${ext}`;
        try {
          await FileSystem.copyAsync({ from: asset.uri, to: dest });
          uri = dest;
        } catch {
          // Sem a cópia, usa o endereço da galeria mesmo.
        }
      }
      animateLayout();
      setBg({ kind: 'photo', uri });
    } catch {
      setPhotoNote('Não consegui abrir a galeria agora. Tente de novo daqui a pouco.');
    }
  };

  const themeGroups: { title: string; kind: 'festivo' | 'estacao' | 'padrao' }[] = [
    { title: 'Festivos', kind: 'festivo' },
    { title: 'Estações do ano', kind: 'estacao' },
    { title: 'Padrão', kind: 'padrao' },
  ];

  const bg = prefs.bg;
  const veilVisible = bg.kind !== 'theme';

  return (
    <ScrollView
      contentContainerStyle={styles.pageContent}
      showsVerticalScrollIndicator={false}
    >
      <Enter index={0}>
        <PageHeader title="Personalização" onBack={onBack} />
      </Enter>

      {/* ----- Classe: Aparência ----- */}
      <Enter index={1}>
        <SectionCard title="Aparência">
          <Text style={styles.subTitle}>Modo</Text>
          <View style={styles.modeRow}>
            {(['light', 'dark'] as const).map((m) => {
              const selected = mode === m;
              return (
                <View key={m} style={{ flex: 1 }}>
                <PressScale
                  style={[styles.modeOption, selected && styles.optionSelected]}
                  onPress={() => setMode(m)}
                  accessibilityLabel={m === 'light' ? 'Modo claro' : 'Modo escuro'}
                  accessibilityState={{ selected }}
                >
                  <View style={[
                    styles.modeSwatch,
                    {
                      backgroundColor: m === 'light' ? BASE_LIGHT.cream : BASE_DARK.cream,
                      borderColor: C.lineL,
                    },
                  ]}>
                    <View style={{
                      width: 14, height: 14, borderRadius: 7,
                      backgroundColor: m === 'light' ? BASE_LIGHT.gold : BASE_DARK.gold,
                      overflow: 'hidden',
                    }}>
                      {m === 'dark' ? (
                        <View style={{
                          position: 'absolute', width: 12, height: 12,
                          borderRadius: 6, top: -2, left: 6,
                          backgroundColor: BASE_DARK.cream,
                        }} />
                      ) : null}
                    </View>
                  </View>
                  <Text style={[styles.optionLabel, selected && styles.optionLabelOn]}>
                    {m === 'light' ? 'Claro' : 'Escuro'}
                  </Text>
                  {selected ? <SelectedMark /> : <View style={{ width: 26 }} />}
                </PressScale>
                </View>
              );
            })}
          </View>

          <Text style={[styles.subTitle, { marginTop: 20 }]}>Tema</Text>
          <PressScale
            style={[styles.themeRow, prefs.themeChoice === 'auto' && styles.optionSelected]}
            onPress={() => setThemeChoice('auto')}
            accessibilityLabel={`Automático, agora ${autoName}`}
            accessibilityState={{ selected: prefs.themeChoice === 'auto' }}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.optionLabel}>Automático</Text>
              <Text style={styles.cardSub}>
                {autoName} agora · segue a festividade da época, senão a
                estação do ano
              </Text>
            </View>
            <ThemeMiniature themeId={autoId} dark={false} />
            <ThemeMiniature themeId={autoId} dark />
            {prefs.themeChoice === 'auto'
              ? <SelectedMark />
              : <View style={{ width: 26 }} />}
          </PressScale>

          {themeGroups.map((group) => (
            <View key={group.kind}>
              <Text style={styles.groupTitle}>{group.title}</Text>
              {THEMES.filter((t) => t.kind === group.kind).map((t) => {
                const selected = prefs.themeChoice === t.id;
                return (
                  <PressScale
                    key={t.id}
                    style={[styles.themeRow, selected && styles.optionSelected]}
                    onPress={() => setThemeChoice(t.id)}
                    accessibilityLabel={`Tema ${t.name}`}
                    accessibilityState={{ selected }}
                  >
                    <Text style={[styles.optionLabel, { flex: 1 }]}>{t.name}</Text>
                    <ThemeMiniature themeId={t.id} dark={false} />
                    <ThemeMiniature themeId={t.id} dark />
                    {selected ? <SelectedMark /> : <View style={{ width: 26 }} />}
                  </PressScale>
                );
              })}
            </View>
          ))}
          <Text style={styles.noteTxt}>
            Valendo agora: {themeName}, modo {isDark ? 'escuro' : 'claro'}.
            Cada tema tem versão clara e escura, como nas miniaturas.
          </Text>
        </SectionCard>
      </Enter>

      {/* ----- Classe: Plano de fundo ----- */}
      <Enter index={2}>
        <SectionCard title="Plano de fundo">
          <View style={styles.bgGrid}>
            <PressScale
              style={[styles.bgTile, bg.kind === 'theme' && styles.optionSelected]}
              onPress={() => { animateLayout(); setBg({ kind: 'theme' }); }}
              accessibilityLabel="Fundo do tema"
              accessibilityState={{ selected: bg.kind === 'theme' }}
            >
              <View style={[styles.bgThumb, { backgroundColor: C.cream }]}>
                <View style={{
                  width: 16, height: 16, borderRadius: 5,
                  backgroundColor: C.green,
                }} />
              </View>
              <Text style={styles.bgTileLabel}>Do tema</Text>
              {bg.kind === 'theme' ? <SelectedMark /> : <View style={{ height: 26 }} />}
            </PressScale>

            {BG_PRESETS.map((preset) => {
              const selected = bg.kind === 'preset' && bg.id === preset.id;
              return (
                <PressScale
                  key={preset.id}
                  style={[styles.bgTile, selected && styles.optionSelected]}
                  onPress={() => {
                    animateLayout();
                    setBg({ kind: 'preset', id: preset.id });
                  }}
                  accessibilityLabel={`Fundo ${preset.name}`}
                  accessibilityState={{ selected }}
                >
                  <View style={styles.bgThumb}>
                    <GradientBands colors={isDark ? preset.dark : preset.light} />
                  </View>
                  <Text style={styles.bgTileLabel}>{preset.name}</Text>
                  {selected ? <SelectedMark /> : <View style={{ height: 26 }} />}
                </PressScale>
              );
            })}

            <PressScale
              style={[styles.bgTile, bg.kind === 'photo' && styles.optionSelected]}
              onPress={() => void pickPhoto()}
              accessibilityLabel="Escolher foto da galeria"
              accessibilityState={{ selected: bg.kind === 'photo' }}
            >
              {bg.kind === 'photo' ? (
                <Image
                  source={{ uri: bg.uri }}
                  style={styles.bgThumb}
                  resizeMode="cover"
                />
              ) : (
                <View style={[styles.bgThumb, styles.photoThumb]}>
                  {/* Paisagem desenhada: sol e montanha. */}
                  <View style={{
                    position: 'absolute', width: 11, height: 11,
                    borderRadius: 6, backgroundColor: C.gold,
                    top: 9, right: 12,
                  }} />
                  <View style={{
                    position: 'absolute', width: 30, height: 30,
                    backgroundColor: C.green, opacity: 0.75,
                    bottom: -16, left: 6,
                    transform: [{ rotate: '45deg' }],
                    borderTopLeftRadius: 5,
                  }} />
                  <View style={{
                    position: 'absolute', width: 24, height: 24,
                    backgroundColor: C.dgreen, opacity: 0.55,
                    bottom: -13, right: 4,
                    transform: [{ rotate: '45deg' }],
                    borderTopLeftRadius: 5,
                  }} />
                </View>
              )}
              <Text style={styles.bgTileLabel}>
                {bg.kind === 'photo' ? 'Trocar foto' : 'Foto da galeria'}
              </Text>
              {bg.kind === 'photo' ? <SelectedMark /> : <View style={{ height: 26 }} />}
            </PressScale>
          </View>

          {photoNote ? <Text style={styles.photoNote}>{photoNote}</Text> : null}

          {veilVisible ? (
            <View>
              <Text style={[styles.subTitle, { marginTop: 18 }]}>
                Véu sobre o fundo
              </Text>
              <Text style={styles.cardSub}>
                Uma camada da cor do tema por cima do fundo, para o texto
                continuar fácil de ler. Veja a prévia ao vivo atrás desta
                página.
              </Text>
              <View style={styles.veilRow}>
                {VEIL_OPTIONS.map((opt) => {
                  const selected =
                    Math.abs(prefs.veilStrength - opt.value) < 0.01;
                  return (
                    <View key={opt.label} style={{ flex: 1 }}>
                    <PressScale
                      style={[styles.veilOption, selected && styles.veilSelected]}
                      onPress={() => setVeilStrength(opt.value)}
                      accessibilityLabel={`Véu ${opt.label.toLowerCase()}`}
                      accessibilityState={{ selected }}
                    >
                      <Text style={[
                        styles.veilLabel, selected && styles.veilLabelOn,
                      ]}>
                        {opt.label}
                      </Text>
                    </PressScale>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : (
            <Text style={styles.noteTxt}>
              Com o fundo do tema, a cor acompanha o tema escolhido. Foto e
              fundos predefinidos ganham um véu para manter a leitura.
            </Text>
          )}
        </SectionCard>
      </Enter>

      {/* ----- Classe: Animações de tela ----- */}
      <Enter index={3}>
        <SectionCard title="Animações de tela">
          <View style={styles.fxRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.optionLabel}>Animação do tema</Text>
              <Text style={styles.cardSub}>
                {fx === 'none'
                  ? `O tema ${themeName} não tem animação de tela. Em temas ` +
                    'como Natal e Inverno, cai neve; no Carnaval, confetes.'
                  : `No tema ${themeName}, a tela ganha ${FX_LABEL[fx]}, ` +
                    'de leve e sem atrapalhar o toque. Segue o tema: ' +
                    'neve no Natal e no Inverno, confetes no Carnaval, ' +
                    'pétalas na Primavera.'}
              </Text>
            </View>
            <Toggle
              value={prefs.fxEnabled}
              onChange={setFxEnabled}
              label="Animação de tela do tema"
            />
          </View>
        </SectionCard>
      </Enter>
    </ScrollView>
  );
}

/* ---------- estilos ---------- */

function makeStyles(C: Palette) {
  return StyleSheet.create({
    pageContent: { paddingHorizontal: 18, paddingTop: 52, paddingBottom: 36 },
    pageHeader: {
      flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 18,
    },
    backBtn: {
      width: 40, height: 40, borderRadius: 20, alignItems: 'center',
      justifyContent: 'center', borderWidth: 1, borderColor: C.lineL,
      backgroundColor: C.softCircle,
    },
    pageTitle: { fontSize: 28, fontWeight: '800', color: C.ink },
    settingsCard: {
      flexDirection: 'row', alignItems: 'center', gap: 16,
      backgroundColor: C.white, borderWidth: 1, borderColor: C.lineL,
      borderRadius: 24, padding: 18,
    },
    settingsIconWrap: {
      width: 64, height: 64, borderRadius: 20, backgroundColor: C.creamCard,
      borderWidth: 1, borderColor: C.lineL,
      alignItems: 'center', justifyContent: 'center',
    },
    cardTitle: { fontSize: 19, fontWeight: '800', color: C.ink },
    cardSub: { fontSize: 14, color: C.mut, marginTop: 3, lineHeight: 19 },
    sectionCard: {
      backgroundColor: C.white, borderWidth: 1, borderColor: C.lineL,
      borderRadius: 24, padding: 18, marginBottom: 16,
    },
    sectionTitle: {
      fontSize: 13, fontWeight: '800', letterSpacing: 1.1,
      color: C.dgreen, textTransform: 'uppercase', marginBottom: 14,
    },
    subTitle: { fontSize: 16, fontWeight: '700', color: C.ink, marginBottom: 10 },
    groupTitle: {
      fontSize: 13.5, fontWeight: '700', color: C.mut,
      marginTop: 16, marginBottom: 8,
    },
    modeRow: { flexDirection: 'row', gap: 12 },
    modeOption: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      borderWidth: 1.5, borderColor: C.lineL, borderRadius: 18, padding: 12,
      backgroundColor: C.creamCard,
    },
    modeSwatch: {
      width: 38, height: 38, borderRadius: 12, borderWidth: 1,
      alignItems: 'center', justifyContent: 'center',
    },
    optionSelected: { borderColor: C.green, backgroundColor: C.greenSoft },
    optionLabel: { fontSize: 16, fontWeight: '700', color: C.ink },
    optionLabelOn: { color: C.dgreen },
    themeRow: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      borderWidth: 1.5, borderColor: C.lineL, borderRadius: 18,
      padding: 12, marginBottom: 10, backgroundColor: C.creamCard,
    },
    noteTxt: { fontSize: 13.5, color: C.mut, lineHeight: 19, marginTop: 6 },
    bgGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    bgTile: {
      width: BG_TILE_W, alignItems: 'center', gap: 7,
      borderWidth: 1.5, borderColor: C.lineL, borderRadius: 18,
      padding: 10, backgroundColor: C.creamCard,
    },
    bgThumb: {
      width: '100%', height: 56, borderRadius: 12, overflow: 'hidden',
      alignItems: 'center', justifyContent: 'center',
      borderWidth: 1, borderColor: C.lineL, position: 'relative',
    },
    photoThumb: { backgroundColor: C.greenSoft },
    bgTileLabel: {
      fontSize: 13, fontWeight: '600', color: C.ink, textAlign: 'center',
    },
    photoNote: {
      fontSize: 14, color: C.danger, lineHeight: 20, marginTop: 14,
    },
    veilRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
    veilOption: {
      height: 46, borderRadius: 23, borderWidth: 1.5,
      borderColor: C.lineL, alignItems: 'center', justifyContent: 'center',
      backgroundColor: C.creamCard,
    },
    veilSelected: { backgroundColor: C.green, borderColor: C.green },
    veilLabel: { fontSize: 15.5, fontWeight: '700', color: C.ink },
    veilLabelOn: { color: C.onAccent },
    fxRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  });
}
