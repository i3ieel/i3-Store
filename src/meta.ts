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

/** Item de galeria pronto para a tela (imagem ou vídeo com poster). */
export interface GalleryMedia {
  type: 'image' | 'video';
  /** Imagem exibida: a captura, ou o poster do vídeo. */
  image: ImageSourcePropType;
  videoUri?: string;
  caption: string;
  aspect?: number | null;
}

export interface AppMeta {
  tagline: string;
  about: string;
  safety: string;
  icon?: ImageSourcePropType;
  iconBg: string;
  iconLabel: string;
  screenshots: ImageSourcePropType[];
  media: GalleryMedia[];
  /** Chip extra da página do aplicativo (além de categoria e Grátis). */
  chip?: string;
}

export const META: Record<string, Omit<AppMeta, 'media'> & { media?: GalleryMedia[] }> = {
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
  'salto-zero': {
    tagline: 'Arena de tiro 2D: pule, mire e vença os bots.',
    about:
      'SALTO ZERO é um jogo de arena 2D em estação orbital: pulo duplo com propulsor, joystick de mira 360°, 12 armas para pegar pela arena e bots com personalidade própria.\n\n• 8 mapas + aleatório, incluindo a nave Aurora inteira com salas, portas automáticas e gravidade baixa fora dela\n• 5 modos: Arena Livre, Equipe x Equipe, Capturar o Núcleo, Defender a Área e Sobrevivência\n• Personalização completa do personagem e skins de armas\n• Aura de escudo e cura, portais, eventos e objetos interativos\n• Controles de toque personalizáveis, música e sons do próprio jogo\n• Funciona sem internet, sem conta dentro do jogo\n\nVersão beta, em teste: pode ter falhas, e sua avaliação ajuda a corrigir.',
    safety:
      'O jogo não pede conta nem internet: configurações e melhor resultado ficam salvos só no seu aparelho. O login com Google é só da loja, para contar um download por conta e ligar sua avaliação ao seu perfil. Nenhum dado é vendido ou compartilhado.',
    icon: require('../assets/apps/salto-zero-icon.png'),
    chip: 'BETA',
    iconBg: '#49308d',
    iconLabel: 'SZ',
    screenshots: [
      require('../assets/apps/salto-shot-01-nave.jpg'),
      require('../assets/apps/salto-shot-02-personalizacao.jpg'),
      require('../assets/apps/salto-shot-03-aura.jpg'),
      require('../assets/apps/salto-shot-04-fora-da-nave.jpg'),
      require('../assets/apps/salto-shot-05-modos.jpg'),
      require('../assets/apps/salto-shot-06-mapa-gelo.jpg'),
      require('../assets/apps/salto-shot-07-mapa-cidade.jpg'),
      require('../assets/apps/salto-shot-08-mapas.jpg'),
    ],
    // Reserva offline: poster/capturas locais; o vídeo em si vem do
    // servidor da loja (mesmo arquivo do site, nos dois endereços).
    media: [
      {
        type: 'video',
        image: require('../assets/apps/salto-zero-video-poster.jpg'),
        videoUri: `${STORE_BASE}/assets/salto-zero-video-v1.mp4`,
        caption: 'Veja o SALTO ZERO em ação',
        aspect: 1.778,
      },
      { type: 'image', image: require('../assets/apps/salto-shot-01-nave.jpg'), caption: 'A nave Aurora: salas e portas automáticas', aspect: 2.166 },
      { type: 'image', image: require('../assets/apps/salto-shot-02-personalizacao.jpg'), caption: 'Personalize seu personagem', aspect: 2.166 },
      { type: 'image', image: require('../assets/apps/salto-shot-03-aura.jpg'), caption: 'Aura de escudo e cura contornando o corpo', aspect: 2.166 },
      { type: 'image', image: require('../assets/apps/salto-shot-04-fora-da-nave.jpg'), caption: 'Fora da nave: gravidade do espaço', aspect: 2.166 },
      { type: 'image', image: require('../assets/apps/salto-shot-05-modos.jpg'), caption: '5 modos de partida', aspect: 2.166 },
      { type: 'image', image: require('../assets/apps/salto-shot-06-mapa-gelo.jpg'), caption: 'Mapa novo: Lua de Gelo', aspect: 2.166 },
      { type: 'image', image: require('../assets/apps/salto-shot-07-mapa-cidade.jpg'), caption: 'Mapa novo: Cidade Abandonada', aspect: 2.166 },
      { type: 'image', image: require('../assets/apps/salto-shot-08-mapas.jpg'), caption: '8 mapas para escolher', aspect: 2.166 },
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
  // Galeria: media do servidor (imagem + vídeo) primeiro; depois as
  // capturas do servidor; por último a reserva local conhecida.
  const serverMedia = (app.media ?? []).filter((m) => m && m.src);
  const localMedia: GalleryMedia[] =
    local?.media ??
    (local?.screenshots ?? []).map((image) => ({ type: 'image', image, caption: '' }));
  const media: GalleryMedia[] = serverMedia.length
    ? serverMedia.map((m) => ({
        type: m.type,
        image: { uri: absolute(m.type === 'video' ? m.poster || m.src : m.src) },
        videoUri: m.type === 'video' ? absolute(m.src) : undefined,
        caption: m.caption || '',
        aspect: m.aspect ?? null,
      }))
    : shots.length
      ? shots.map((u) => ({ type: 'image' as const, image: { uri: absolute(u) }, caption: '' }))
      : localMedia;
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
    media,
  };
};
