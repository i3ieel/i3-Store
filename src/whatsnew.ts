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

- Card de nova versão na tela inicial, do mesmo jeito do Minha Escala: quando um aplicativo instalado tiver versão nova, o card mostra a versão, o botão de baixar, a barra de progresso real do download e o botão de instalar, tudo sem sair da tela inicial.
- Card "O que mudou" ao abrir a nova versão da i3-Store, com as mudanças da versão instalada, mostrado uma vez por versão.

## Melhorado

- Like e dislike nos comentários mais simples: mãozinhas vazadas que ficam preenchidas e com cor ao votar (verde no like, vermelho no dislike), no carrossel e na janela completa de comentários.
- Removido o botão "Editar sua avaliação" da página do aplicativo, já que a mesma opção fica nos três pontinhos do card de comentário e nas estrelas.`;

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
