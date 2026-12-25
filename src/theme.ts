// Sistema de temas da i3-Store (v1.0.4): modo claro/escuro (sol/lua),
// temas festivos e de estação (cada um com versão clara e escura),
// troca automática (festividade primeiro, senão a estação do ano no
// hemisfério sul), plano de fundo predefinido ou foto da galeria e
// animações de tela por tema. Escolhas salvas no aparelho.
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
} from 'react';

export type Mode = 'light' | 'dark';

/**
 * Dourado da bolinha-guia de atualização da própria i3-Store: a MESMA
 * cor em toda a trilha (foto na Home → engrenagem na Conta → card
 * Informações do app → botão Atualizar), em qualquer tema/modo — por
 * isso é fixa e não usa o `gold` do tema (que muda, ex.: vermelho no
 * Natal). Legível no claro e no escuro.
 */
export const UPDATE_GOLD = '#f7b500';
/** Texto sobre o dourado (botão Atualizar). */
export const UPDATE_GOLD_INK = '#3a2a00';
/** Fundo suave do destaque dourado (sobre claro ou escuro). */
export const UPDATE_GOLD_SOFT = 'rgba(247,181,0,0.16)';
export type ThemeId =
  | 'padrao' | 'natal' | 'ano-novo' | 'carnaval' | 'pascoa'
  | 'festa-junina' | 'halloween'
  | 'verao' | 'outono' | 'inverno' | 'primavera';
export type FxKind =
  | 'none' | 'snow' | 'sparkles' | 'confetti' | 'petals'
  | 'leaves' | 'rain' | 'stars';

export interface Palette {
  cream: string;      // fundo da tela
  white: string;      // superfície (cards)
  ink: string;        // texto principal
  mut: string;        // texto secundário
  green: string;      // cor de destaque / botões
  dgreen: string;     // destaque escuro (ícones, títulos de seção)
  gold: string;
  lgold: string;      // fundo suave dourado
  dark: string;
  surf: string;
  lineD: string;
  mutD: string;
  lineL: string;      // bordas
  greenSoft: string;  // fundo suave do destaque
  mint: string;
  mintSoft: string;
  danger: string;
  creamCard: string;  // card alternativo
  softCircle: string; // círculo suave (botões redondos)
  onAccent: string;   // texto sobre o botão de destaque
  veil: string;       // véu sobre foto de fundo (legibilidade)
}

const LIGHT: Palette = {
  cream: '#f7f4ec', white: '#ffffff', ink: '#1c1e1c', mut: '#696e69',
  green: '#0b6b4a', dgreen: '#063d2e', gold: '#d99a06', lgold: '#fcf0cd',
  dark: '#131314', surf: '#202022', lineD: '#3a3a3c', mutD: '#aaaaa8',
  lineL: '#e1dccd', greenSoft: '#dcf0e4', mint: '#78dcb0',
  mintSoft: '#96dcb9', danger: '#b3261e', creamCard: '#faf6ea',
  softCircle: '#f0ede3', onAccent: '#ffffff', veil: 'rgba(247,244,236,0.82)',
};

const DARK: Palette = {
  cream: '#121614', white: '#1e2421', ink: '#f2f4f1', mut: '#a7b0a9',
  green: '#2ea97c', dgreen: '#8fd8b8', gold: '#e8b33c', lgold: '#3a2f14',
  dark: '#0c0e0d', surf: '#232a26', lineD: '#39423c', mutD: '#9aa69d',
  lineL: '#313a35', greenSoft: '#17382a', mint: '#78dcb0',
  mintSoft: '#96dcb9', danger: '#f28b82', creamCard: '#232a26',
  softCircle: '#2a332e', onAccent: '#06231a', veil: 'rgba(18,22,20,0.84)',
};

interface ThemeDef {
  id: ThemeId;
  name: string;
  kind: 'festivo' | 'estacao' | 'padrao';
  fx: FxKind;
  light: Partial<Palette>;
  dark: Partial<Palette>;
  /** cores das partículas da animação de tela */
  fxColors: string[];
}

export const THEMES: ThemeDef[] = [
  {
    id: 'padrao', name: 'Padrão i3-Store', kind: 'padrao', fx: 'none',
    light: {}, dark: {}, fxColors: [],
  },
  {
    id: 'natal', name: 'Natal', kind: 'festivo', fx: 'snow',
    light: {
      cream: '#f4f7f0', green: '#14663c', dgreen: '#0a3d24', gold: '#c62828',
      lgold: '#fde8e8', greenSoft: '#d9efdd', lineL: '#d8e2d2',
      creamCard: '#fbf7ec', softCircle: '#e9f0e2', veil: 'rgba(244,247,240,0.84)',
    },
    dark: {
      cream: '#0d1a12', white: '#16241a', green: '#3cb371', dgreen: '#9fe3bb',
      gold: '#ef6a5e', lgold: '#3d1d1a', greenSoft: '#173d27',
      lineL: '#2a4032', creamCard: '#1a2b1f', softCircle: '#213629',
      onAccent: '#06231a', veil: 'rgba(13,26,18,0.86)',
    },
    fxColors: ['#ffffff', '#e8f2ff', '#ffd9d9'],
  },
  {
    id: 'ano-novo', name: 'Ano Novo', kind: 'festivo', fx: 'sparkles',
    light: {
      cream: '#f7f5ee', green: '#8a6d1d', dgreen: '#5c4a12', gold: '#d99a06',
      lgold: '#fcf0cd', greenSoft: '#f3ead0', lineL: '#e6dec6',
      softCircle: '#f1ecdb', onAccent: '#ffffff', veil: 'rgba(247,245,238,0.84)',
    },
    dark: {
      cream: '#14120c', white: '#221f16', green: '#e8b33c', dgreen: '#f5d78a',
      gold: '#f5c542', lgold: '#3a2f14', greenSoft: '#38300f',
      lineL: '#403a26', creamCard: '#28241a', softCircle: '#302b1d',
      onAccent: '#2a2005', veil: 'rgba(20,18,12,0.86)',
    },
    fxColors: ['#f5c542', '#ffe9a8', '#ffffff'],
  },
  {
    id: 'carnaval', name: 'Carnaval', kind: 'festivo', fx: 'confetti',
    light: {
      cream: '#fdf4f8', green: '#b0307a', dgreen: '#701c4e', gold: '#f29900',
      lgold: '#fdeeda', greenSoft: '#fbe0ee', lineL: '#f0d5e2',
      creamCard: '#fff8ef', softCircle: '#f9e6f0', veil: 'rgba(253,244,248,0.84)',
    },
    dark: {
      cream: '#1a1016', white: '#281a22', green: '#ec6aa8', dgreen: '#f7b8d4',
      gold: '#ffb03a', lgold: '#3d2a10', greenSoft: '#40203a',
      lineL: '#46303e', creamCard: '#2f1f29', softCircle: '#382631',
      onAccent: '#2b0f1e', veil: 'rgba(26,16,22,0.86)',
    },
    fxColors: ['#ec6aa8', '#ffb03a', '#3cb371', '#4aa8e0', '#9a6ae0'],
  },
  {
    id: 'pascoa', name: 'Páscoa', kind: 'festivo', fx: 'petals',
    light: {
      cream: '#f6f8f1', green: '#5b8c3e', dgreen: '#3a5c27', gold: '#e08bb0',
      lgold: '#fdeef4', greenSoft: '#e4f0d8', lineL: '#dde6cf',
      creamCard: '#fdf6ec', softCircle: '#ecf2e0', veil: 'rgba(246,248,241,0.84)',
    },
    dark: {
      cream: '#121a10', white: '#1c261a', green: '#93c46d', dgreen: '#c4e3a8',
      gold: '#f0a8c4', lgold: '#38222e', greenSoft: '#263d1c',
      lineL: '#33452c', creamCard: '#222e20', softCircle: '#293826',
      onAccent: '#16260c', veil: 'rgba(18,26,16,0.86)',
    },
    fxColors: ['#f7c8dc', '#ffffff', '#d9efc0'],
  },
  {
    id: 'festa-junina', name: 'Festa Junina', kind: 'festivo', fx: 'confetti',
    light: {
      cream: '#fdf6e9', green: '#c25e10', dgreen: '#7c3c08', gold: '#d99a06',
      lgold: '#fcf0cd', greenSoft: '#fbe6d2', lineL: '#eeddc2',
      creamCard: '#fffaf0', softCircle: '#f7ecd8', veil: 'rgba(253,246,233,0.84)',
    },
    dark: {
      cream: '#1c140c', white: '#2a1f14', green: '#f09543', dgreen: '#fbc793',
      gold: '#f5c542', lgold: '#3d2f10', greenSoft: '#452c12',
      lineL: '#4a3823', creamCard: '#33261a', softCircle: '#3d2e1e',
      onAccent: '#2b1805', veil: 'rgba(28,20,12,0.86)',
    },
    fxColors: ['#f09543', '#e05252', '#f5c542', '#4aa8e0', '#3cb371'],
  },
  {
    id: 'halloween', name: 'Halloween', kind: 'festivo', fx: 'leaves',
    light: {
      cream: '#f8f3ec', green: '#c25e10', dgreen: '#4a2c5a', gold: '#7a4a9e',
      lgold: '#efe6f7', greenSoft: '#fbe6d2', lineL: '#e6d9c8',
      creamCard: '#fdf8ef', softCircle: '#f1e8da', veil: 'rgba(248,243,236,0.84)',
    },
    dark: {
      cream: '#150f1c', white: '#221830', green: '#f09543', dgreen: '#cba6ec',
      gold: '#b07fe0', lgold: '#2e1f45', greenSoft: '#452c12',
      lineL: '#3a2c4d', creamCard: '#291d3a', softCircle: '#322442',
      onAccent: '#2b1805', veil: 'rgba(21,15,28,0.86)',
    },
    fxColors: ['#f09543', '#b07fe0', '#8a6a4a'],
  },
  {
    id: 'verao', name: 'Verão', kind: 'estacao', fx: 'sparkles',
    light: {
      cream: '#fdf8ec', green: '#0e7c86', dgreen: '#08525a', gold: '#f29900',
      lgold: '#fdeeda', greenSoft: '#d8f0f2', lineL: '#e8e0c4',
      creamCard: '#fffdf4', softCircle: '#f5eed6', veil: 'rgba(253,248,236,0.84)',
    },
    dark: {
      cream: '#0e1a1c', white: '#16282b', green: '#3fc1cc', dgreen: '#a5e6ec',
      gold: '#ffb03a', lgold: '#3d2a10', greenSoft: '#123a3f',
      lineL: '#27444a', creamCard: '#1c3134', softCircle: '#223a3e',
      onAccent: '#04262b', veil: 'rgba(14,26,28,0.86)',
    },
    fxColors: ['#ffd76a', '#fff3c4', '#a5e6ec'],
  },
  {
    id: 'outono', name: 'Outono', kind: 'estacao', fx: 'leaves',
    light: {
      cream: '#faf3e8', green: '#b35c1e', dgreen: '#713a10', gold: '#c98a1b',
      lgold: '#f9ecd2', greenSoft: '#f6e2cc', lineL: '#ead9bd',
      creamCard: '#fdf9f0', softCircle: '#f3e8d2', veil: 'rgba(250,243,232,0.84)',
    },
    dark: {
      cream: '#1a130c', white: '#281d13', green: '#e8934c', dgreen: '#f7c793',
      gold: '#e8b33c', lgold: '#3d2f10', greenSoft: '#422a12',
      lineL: '#46331f', creamCard: '#30241a', softCircle: '#392b1e',
      onAccent: '#2b1805', veil: 'rgba(26,19,12,0.86)',
    },
    fxColors: ['#e8934c', '#c25e10', '#e8b33c', '#a85b2a'],
  },
  {
    id: 'inverno', name: 'Inverno', kind: 'estacao', fx: 'snow',
    light: {
      cream: '#f2f6fa', green: '#2e6da8', dgreen: '#1c476e', gold: '#7fb3d9',
      lgold: '#e4f0fa', greenSoft: '#dbeaf6', lineL: '#d3e0ec',
      creamCard: '#f8fbfd', softCircle: '#e4edf5', veil: 'rgba(242,246,250,0.84)',
    },
    dark: {
      cream: '#0d141c', white: '#16212d', green: '#6db3e8', dgreen: '#b8dcf7',
      gold: '#a8cfe8', lgold: '#1e3247', greenSoft: '#17334d',
      lineL: '#2a3f55', creamCard: '#1c2a38', softCircle: '#22344a',
      onAccent: '#08233a', veil: 'rgba(13,20,28,0.86)',
    },
    fxColors: ['#ffffff', '#dcefff', '#b8dcf7'],
  },
  {
    id: 'primavera', name: 'Primavera', kind: 'estacao', fx: 'petals',
    light: {
      cream: '#f7faf0', green: '#4e9a3d', dgreen: '#2f6324', gold: '#e08bb0',
      lgold: '#fdeef4', greenSoft: '#e0f2d4', lineL: '#d9e8c8',
      creamCard: '#fdf8ee', softCircle: '#eaf3dc', veil: 'rgba(247,250,240,0.84)',
    },
    dark: {
      cream: '#111a0e', white: '#1b2817', green: '#84cc68', dgreen: '#bfe8a8',
      gold: '#f0a8c4', lgold: '#38222e', greenSoft: '#243d1a',
      lineL: '#31472a', creamCard: '#212f1d', softCircle: '#283a22',
      onAccent: '#12260a', veil: 'rgba(17,26,14,0.86)',
    },
    fxColors: ['#f7c8dc', '#ffffff', '#cdeeb4'],
  },
];

export const themeDef = (id: ThemeId): ThemeDef =>
  THEMES.find((t) => t.id === id) ?? THEMES[0];

/** Domingo de Páscoa (computus) do ano. */
function easter(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

const DAY = 86400000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Tema automático: festividade da época primeiro; sem festividade, a
 *  estação do ano (hemisfério sul). */
export function autoTheme(now = new Date()): ThemeId {
  const t = startOfDay(now);
  const y = now.getFullYear();
  const inWin = (from: Date, to: Date) => t >= startOfDay(from) && t <= startOfDay(to);
  // Ano Novo atravessa a virada do ano.
  if (inWin(new Date(y, 11, 26), new Date(y, 11, 31)) ||
      inWin(new Date(y, 0, 1), new Date(y, 0, 6))) return 'ano-novo';
  if (inWin(new Date(y, 11, 1), new Date(y, 11, 25))) return 'natal';
  const pascoa = easter(y);
  const carnavalTue = new Date(pascoa.getTime() - 47 * DAY);
  if (inWin(new Date(carnavalTue.getTime() - 4 * DAY),
            new Date(carnavalTue.getTime() + 1 * DAY))) return 'carnaval';
  if (inWin(new Date(pascoa.getTime() - 7 * DAY),
            new Date(pascoa.getTime() + 1 * DAY))) return 'pascoa';
  if (inWin(new Date(y, 5, 1), new Date(y, 5, 30))) return 'festa-junina';
  if (inWin(new Date(y, 9, 25), new Date(y, 9, 31))) return 'halloween';
  // Estações (sul): verão 21/dez–19/mar, outono 20/mar–20/jun,
  // inverno 21/jun–22/set, primavera 23/set–20/dez.
  const md = (now.getMonth() + 1) * 100 + now.getDate();
  if (md >= 1221 || md <= 319) return 'verao';
  if (md <= 620) return 'outono';
  if (md <= 922) return 'inverno';
  return 'primavera';
}

export type BgChoice =
  | { kind: 'theme' }
  | { kind: 'preset'; id: string }
  | { kind: 'photo'; uri: string };

/** Fundos predefinidos (gradientes desenhados com Views, sem imagem). */
export const BG_PRESETS: { id: string; name: string; light: string[]; dark: string[] }[] = [
  { id: 'floresta', name: 'Floresta', light: ['#e6f2e4', '#cfe8d2', '#a8d8b0'], dark: ['#0d1f14', '#12301e', '#1a4a2e'] },
  { id: 'oceano', name: 'Oceano', light: ['#e2f2fa', '#c4e4f5', '#93c8e8'], dark: ['#0a1a2a', '#10293f', '#1a4266'] },
  { id: 'por-do-sol', name: 'Pôr do sol', light: ['#fdf0dd', '#fad9b0', '#f5b97a'], dark: ['#2a1608', '#42220e', '#66350f'] },
  { id: 'lavanda', name: 'Lavanda', light: ['#f0eaf8', '#ddd0f2', '#bda3e3'], dark: ['#1a1229', '#281b42', '#3d2a66'] },
  { id: 'areia', name: 'Areia', light: ['#faf3e3', '#f2e3c4', '#e3cb9a'], dark: ['#211a0e', '#332814', '#4d3d1a'] },
  { id: 'noite', name: 'Noite estrelada', light: ['#e8ecf5', '#ccd6ec', '#a3b4dd'], dark: ['#0a0f24', '#121a3d', '#1f2c63'] },
];

export interface Prefs {
  mode: Mode;
  /** 'auto' = festivo/estação sozinho; senão o tema escolhido. */
  themeChoice: 'auto' | ThemeId;
  bg: BgChoice;
  /** força do véu sobre foto/preset: 0.55 | 0.72 | 0.86 */
  veilStrength: number;
  fxEnabled: boolean;
  loaded: boolean;
}

const PREFS_KEY = 'i3store:prefs:v1';
const DEFAULTS: Prefs = {
  mode: 'light', themeChoice: 'auto', bg: { kind: 'theme' },
  veilStrength: 0.72, fxEnabled: true, loaded: false,
};

export interface ThemeCtx {
  C: Palette;
  mode: Mode;
  isDark: boolean;
  themeId: ThemeId;          // tema efetivo (auto resolvido)
  themeName: string;
  fx: FxKind;
  fxColors: string[];
  prefs: Prefs;
  setMode: (m: Mode) => void;
  toggleMode: () => void;
  setThemeChoice: (c: 'auto' | ThemeId) => void;
  setBg: (b: BgChoice) => void;
  setVeilStrength: (v: number) => void;
  setFxEnabled: (v: boolean) => void;
}

const Ctx = createContext<ThemeCtx | null>(null);

export function ThemeProvider(props: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);

  useEffect(() => {
    AsyncStorage.getItem(PREFS_KEY)
      .then((raw) => {
        if (raw) {
          const saved = JSON.parse(raw);
          setPrefs({ ...DEFAULTS, ...saved, loaded: true });
        } else {
          setPrefs({ ...DEFAULTS, loaded: true });
        }
      })
      .catch(() => setPrefs({ ...DEFAULTS, loaded: true }));
  }, []);

  const update = useCallback((patch: Partial<Prefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch, loaded: true };
      const { loaded, ...save } = next;
      AsyncStorage.setItem(PREFS_KEY, JSON.stringify(save)).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo<ThemeCtx>(() => {
    const themeId: ThemeId =
      prefs.themeChoice === 'auto' ? autoTheme() : prefs.themeChoice;
    const def = themeDef(themeId);
    const base = prefs.mode === 'dark' ? DARK : LIGHT;
    const C: Palette = { ...base, ...(prefs.mode === 'dark' ? def.dark : def.light) };
    return {
      C,
      mode: prefs.mode,
      isDark: prefs.mode === 'dark',
      themeId,
      themeName: def.name,
      fx: def.fx,
      fxColors: def.fxColors,
      prefs,
      setMode: (m) => update({ mode: m }),
      toggleMode: () => update({ mode: prefs.mode === 'dark' ? 'light' : 'dark' }),
      setThemeChoice: (c) => update({ themeChoice: c }),
      setBg: (b) => update({ bg: b }),
      setVeilStrength: (v) => update({ veilStrength: v }),
      setFxEnabled: (v) => update({ fxEnabled: v }),
    };
  }, [prefs, update]);

  return React.createElement(Ctx.Provider, { value }, props.children);
}

export function useTheme(): ThemeCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useTheme fora do ThemeProvider');
  return ctx;
}

/** Compatibilidade: paleta clara padrão (só para valores fora de componente). */
export const C: Palette = LIGHT;
