// Apresentação dos aplicativos. A fonte principal é o servidor
// (/api/catalog traz iconUrl/tagline/about/safety/chip/capturas), para
// aplicativo futuro entrar na loja só pelo catálogo, sem compilar a
// loja de novo. O mapa local abaixo é só reserva honesta offline para
// os aplicativos já conhecidos (catálogo antigo em cache, primeira
// abertura sem internet); aplicativo novo sem dados do servidor ganha
// iniciais do nome, nunca texto inventado. Versão, data, tamanho e
// novidades vêm do catálogo (release do GitHub), como sempre.
import type { ImageSourcePropType } from 'react-native';
import { STORE_BASE } from './api';
import type { CatalogApp } from './types';

export interface AppMeta {
  tagline: string;
  about: string;
  safety: string;
  icon?: ImageSourcePropType;
  iconBg: string;
  iconLabel: string;
  screenshots: ImageSourcePropType[];
  /** Chip extra da página do aplicativo (além de categoria e Grátis). */
  chip?: string;
}

export const META: Record<string, AppMeta> = {
  'minha-escala': {
    tagline: 'Trabalho, folga, horas e clima no bolso.',
    about:
      'Seu mês inteiro de trabalho e folga num calendário só: escalas 5x2, 6x1, 6x3 e 12x36, feriados, horas trabalhadas e previsão do tempo nas folgas. Login com Google guarda seus dados na nuvem, grátis.',
    safety:
      'Login oficial com Google (Firebase). Suas anotações e configurações ficam na sua conta e só você acessa. O aplicativo não vende nem compartilha seus dados.',
    icon: require('../assets/apps/minha-escala-icon.png'),
    chip: 'Escala de trabalho',
    iconBg: '#063d2e',
    iconLabel: 'ME',
    screenshots: [
      require('../assets/apps/shot-01-calendario.jpg'),
      require('../assets/apps/shot-02-escala.jpg'),
      require('../assets/apps/shot-03-resumo.jpg'),
      require('../assets/apps/shot-04-horas.jpg'),
      require('../assets/apps/shot-05-clima.jpg'),
      require('../assets/apps/shot-06-legenda-detalhe.jpg'),
      require('../assets/apps/shot-07-tema.jpg'),
      require('../assets/apps/shot-08-login.jpg'),
    ],
  },
  'i3-store': {
    tagline: 'Loja oficial dos seus aplicativos.',
    about:
      'A loja dos aplicativos do Gabriel: baixe, atualize e avalie num lugar só. Quando sair versão nova de um aplicativo instalado, a i3-Store avisa por notificação e o botão vira ATUALIZAR.',
    safety:
      'Login oficial com Google (Firebase), o mesmo da loja no site. O download é contado uma vez por conta. Nenhum aplicativo instala em silêncio: o Android sempre pede sua confirmação.',
    icon: require('../assets/i3-store-icon.png'),
    chip: 'Atualizações',
    iconBg: '#063d2e',
    iconLabel: 'i3',
    screenshots: [],
  },
  'lista-de-compras': {
    tagline: 'Listas com preço, quantidade e total automático.',
    about:
      'Listas de compras com preço, quantidade e total automático, leitura de etiqueta da prateleira e código de barras. Finalizar compra guarda o histórico com data e hora. Login com Google guarda seus dados na nuvem, grátis. Versão beta, em teste: pode ter falhas, e sua avaliação ajuda a corrigir.',
    safety:
      'Login oficial com Google (Firebase). Suas listas ficam na sua conta e só você acessa. A foto da etiqueta é lida na hora e descartada, sem ir para a galeria. O aplicativo não vende nem compartilha seus dados.',
    icon: require('../assets/apps/lista-de-compras-icon.png'),
    chip: 'BETA',
    iconBg: '#b45309',
    iconLabel: '✓',
    // Capturas das telas reais da beta 0.1.0-beta.1 (reserva offline;
    // a galeria principal vem do catálogo do servidor). Quando a
    // interface da Lista mudar de versão, regenerar as capturas.
    screenshots: [
      require('../assets/apps/lista-shot-01-inicio.jpg'),
      require('../assets/apps/lista-shot-02-lista.jpg'),
      require('../assets/apps/lista-shot-03-scanner.jpg'),
      require('../assets/apps/lista-shot-04-tema.jpg'),
      require('../assets/apps/lista-shot-05-login.jpg'),
    ],
  },
  'site-de-ofertas': {
    tagline: 'Compare preços e ache a melhor oferta.',
    about: 'Futuro aplicativo: comparação de preços com anúncios reais das lojas.',
    safety: 'Ainda em preparação.',
    iconBg: '#1d4ed8',
    iconLabel: '%',
    screenshots: [],
  },
};

const absolute = (url: string): string =>
  url.startsWith('http') ? url : `${STORE_BASE}${url.startsWith('/') ? '' : '/'}${url}`;

const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

/** Apresentação de um aplicativo do catálogo: servidor primeiro,
 *  reserva local conhecida depois, iniciais honestas por último. */
export const metaOf = (app: CatalogApp): AppMeta => {
  const local = META[app.id];
  const shots = (app.screenshots ?? []).filter(Boolean);
  return {
    tagline: app.tagline || local?.tagline || '',
    about: app.about || local?.about || '',
    safety: app.safety || local?.safety || '',
    icon: app.iconUrl ? { uri: absolute(app.iconUrl) } : local?.icon,
    chip: app.chip || local?.chip || (app.beta ? 'BETA' : undefined),
    iconBg: app.iconBg || local?.iconBg || '#063d2e',
    iconLabel: app.iconLabel || local?.iconLabel || initialsOf(app.name),
    screenshots: shots.length
      ? shots.map((u) => ({ uri: absolute(u) }))
      : local?.screenshots ?? [],
  };
};
