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

- Informações do app reorganizada: ao lado do nome i3-Store fica um cardzinho pequeno dizendo só que você está na versão mais recente (ou que há versão nova na tela inicial). Saiu o mecanismo de atualizar de dentro das Configurações — atualizar é só no card de nova versão da tela inicial, sem duplicar. A bolinha dourada agora guia para o Início.
- Like e dislike dos comentários com as mãozinhas de contorno grosso da referência, desenhadas em vetor, e animação refeita ao pressionar: a mãozinha salta, vira para o símbolo da festividade ou estação (no Natal, a árvore) com brilhos ao redor e volta preenchida na cor do voto. Respeita o "reduzir movimento" do celular.
- Segurança dos dados fechado mostra só o título e a setinha; a descrição só aparece com o card aberto.
- Seus aplicativos mostra só quantos aplicativos estão instalados.
- Sair da conta virou o ícone Power vermelho no card do perfil, ao lado do sol/lua e da engrenagem; tocando, aparece a mesma confirmação de antes. O card grande de sair saiu da Conta.`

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
