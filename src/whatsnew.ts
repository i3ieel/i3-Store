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

- Modo escuro e claro para a loja inteira: na Conta, ao lado do seu card, o solzinho vira luazinha com animação e troca o modo; tocando de novo, volta.
- Configurações pela engrenagem ao lado do card da conta, com o card de Personalização.
- Personalização completa por classes: temas festivos (Natal, Ano Novo, Carnaval, Páscoa, Festa Junina e Halloween) e de estação (Verão, Outono, Inverno e Primavera), cada um com versão clara e escura; no Automático, a festividade da época entra sozinha e, sem festividade, entra o tema da estação do ano.
- Plano de fundo da loja: do tema, fundos predefinidos ou uma foto da sua galeria, com intensidade do véu para continuar tudo legível.
- Animações de tela conforme o tema (neve no Natal e no Inverno, confetes no Carnaval e na Festa Junina, pétalas na Páscoa e na Primavera, folhas no Outono e no Halloween, brilhos no Ano Novo e no Verão), com opção de desligar.
- Recomendações de outros aplicativos no final da página de cada aplicativo, crescendo sozinhas conforme a loja ganha aplicativos novos.
- Aviso de versão nova só no primeiro acesso, junto com o pedido de permissão das notificações; a loja se atualiza sozinha em silêncio, sem precisar puxar a tela.

## Melhorado

- Barra inferior nova e mais bonita, só com Início e Conta; a busca continua no topo da tela inicial.
- Página do aplicativo mais limpa: saiu o card Novidades (as notas continuam em Sobre este app) e o Suporte para apps ficou só com o desenvolvedor e o e-mail de contato, com o GitHub do Gabriel na parte dos comentários.
- Conta mais limpa: saiu o card com a versão instalada da i3-Store, que já aparece em Seus aplicativos.
- Avaliar pelas estrelas e comentar agora funciona sempre de primeira, inclusive entrando na conta no meio do caminho.
- Segurança dos dados expande sem sobrepor o texto.
- Like e dislike dos comentários redesenhados, vazados e preenchidos com cor ao votar, respondendo na hora do toque.
- Apagar um comentário agora tem animação suave: o card encolhe e some sem os outros pularem.
- Saíram o aviso de catálogo na tela inicial e o círculo de puxar para recarregar; as versões vêm direto do GitHub e a loja confere sozinha ao abrir, ao voltar e de tempos em tempos com ela aberta.`;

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
