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

- Card "Informações do app" nas Configurações: informações da própria i3-Store (versão instalada, desenvolvedor) e a função de atualizar a loja quando houver versão nova, com download e progresso real e instalação confirmada pelo Android. Sem versão nova, mostra que você já está na versão mais recente.
- Bolinha-guia dourada quando houver versão nova da i3-Store: no canto da sua foto na tela inicial, na engrenagem da Conta e no card Informações do app, sempre na mesma cor, guiando até o botão de atualizar. Some quando a loja estiver atualizada.
- Recomendações "Você também pode gostar" em carrossel: cada outro aplicativo em seu próprio card, deslizando para o lado e mostrando a bordinha do próximo. A própria i3-Store não entra mais nas recomendações, e a lista cresce sozinha conforme a loja ganha aplicativos novos.

## Melhorado

- Avaliação salva de primeira: ao publicar, ela aparece na página na hora e a loja confere no servidor até confirmar — sem precisar tentar várias vezes. Se algo falhar, o aviso aparece sem fechar a folha nem perder o texto.
- Apagar a avaliação mantém a animação e, em vez do card vazio bugado, fica o card "Ver todas as avaliações". Com avaliação de verdade, continua como já era.
- Detecção de aplicativo já instalado corrigida: mesmo baixado fora da loja, a i3-Store reconhece o que está no celular e mostra ABRIR ou ATUALIZAR em vez de OBTER.
- Saiu o botão "Avaliar este aplicativo": para avaliar, são as estrelas no topo da página do aplicativo.
- O card "Gabriel no GitHub" agora fica dentro do "Suporte para apps" expandido, junto do desenvolvedor e do e-mail — fechou o Suporte, ele fecha junto.
- Card de Personalização nas Configurações simplificado e mais bonitinho.`;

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
