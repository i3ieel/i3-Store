// "O que mudou" da própria i3-Store: ao abrir uma versão nova instalada,
// a tela inicial mostra as mudanças dela uma vez (guardamos a última
// versão vista neste aparelho). As notas vêm do catálogo quando a versão
// publicada é a mesma da instalada; senão usamos o texto embutido desta
// versão (atualizado a cada release, igual ao CHANGELOG/release).
import AsyncStorage from '@react-native-async-storage/async-storage';
import appJson from '../app.json';

export const CURRENT_VERSION: string = appJson.expo.version;

const SEEN_KEY = 'i3store-whatsnew-seen-version';

/** Notas embutidas da versão atual (mesmo texto da release). */
export const BUNDLED_NOTES = `## Adicionado

- Galeria com vídeo: a página de um aplicativo pode mostrar um vídeo de apresentação na galeria, com capa e botão de play. Tocando, o vídeo abre em tela cheia, reproduz e pausa no toque e tem botão de tela cheia; ao deslizar para outra imagem ou fechar, ele pausa sozinho. As galerias de fotos dos outros aplicativos continuam iguais.
- O SALTO ZERO entra na loja como BETA: jogo de arena 2D com ícone de verdade, selo BETA na lista, na busca e na página do aplicativo, vídeo e capturas na galeria, botão OBTER/ATUALIZAR/ABRIR com detecção de instalado e avaliações começando do zero. Versão, tamanho, data e novidades vêm da release beta publicada no GitHub, como nos outros aplicativos — e quando sair beta nova, a loja avisa e o botão vira ATUALIZAR.`

/**
 * true quando esta versão ainda não foi "vista" neste aparelho.
 * Na estreia do recurso (nenhuma versão guardada) também mostra uma vez,
 * para quem acabou de atualizar ver as mudanças da versão nova.
 */
export async function shouldShowWhatsNew(): Promise<boolean> {
  try {
    const seen = await AsyncStorage.getItem(SEEN_KEY);
    return seen !== CURRENT_VERSION;
  } catch {
    return false;
  }
}

export async function markWhatsNewSeen(): Promise<void> {
  await AsyncStorage.setItem(SEEN_KEY, CURRENT_VERSION).catch(() => {});
}
