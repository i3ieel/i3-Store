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

- Instagram Oficial e Facebook Oficial ao final de Informações do app: cards no estilo do "Gabriel no GitHub", com selo verificado e "Em breve" em dourado. Tocando, um card flutuante avisa que as redes sociais do projeto e do criador ainda não estão disponíveis.
- Like e dislike com mãozinhas novas de contorno (referência do YouTube) e animação sazonal ao votar: a mãozinha vira por um instante o símbolo da festividade ou estação do tema automático — no Natal, uma árvore de Natal — e volta preenchida na cor do voto. Respeita o "reduzir movimento" do celular.

## Melhorado

- Publicar avaliação sem aviso falso: salvou, a folha fecha na hora confiando na confirmação do servidor e a avaliação já aparece na página; a conferência da lista continua silenciosa em segundo plano. Erro de verdade continua avisando sem fechar a folha nem perder o texto.
- Segurança dos dados sem sobrepor nem cortar o texto ao expandir e fechar, e a primeira expansão do Suporte para apps agora abre suave como as seguintes — o mesmo acerto vale para os outros expansíveis.
- Informações do app mais limpa: saíram "Loja de aplicativos", "A loja oficial dos seus aplicativos" e a linha de Atualizações; a versão instalada e o desenvolvedor Gabriel Silva agora ficam num subcard dentro do card do nome. Atualizar a loja e a bolinha dourada continuam iguais.`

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
