// Textos e imagens locais de apresentação. Versão, data, tamanho e
// novidades NÃO ficam aqui: vêm do /api/catalog (release do GitHub).
import type { ImageSourcePropType } from 'react-native';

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
    about: 'Futuro aplicativo: listas de compras com leitura de etiqueta e código de barras.',
    safety: 'Ainda em preparação.',
    iconBg: '#b45309',
    iconLabel: '✓',
    screenshots: [],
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

export const metaOf = (id: string): AppMeta =>
  META[id] ?? {
    tagline: '',
    about: '',
    safety: '',
    iconBg: '#063d2e',
    iconLabel: '?',
    screenshots: [],
  };
