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
export const BUNDLED_NOTES = `## Melhorado

- Aplicativo novo na loja sem atualizar a loja: a i3-Store agora enxerga qualquer aplicativo inicializável instalado no celular (não só os declarados um a um) e busca ícone, textos e capturas de cada aplicativo no catálogo do servidor. Quando entrar um aplicativo novo do Gabriel, ele já aparece na lista com ícone de verdade e botão OBTER/ATUALIZAR/ABRIR funcionando, sem precisar de uma versão nova da loja para cada lançamento.`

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
