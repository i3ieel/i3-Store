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

- Confirmação de apagar estilizada, no visual da loja: diálogo próprio arredondado, no tema claro, escuro e festivo, com entrada e saída suaves e o botão Apagar em destaque. O mesmo diálogo vale para apagar comentário, sair da conta e os demais avisos — saiu o alerta cinza padrão do Android.
- Animação ao voltar: página do aplicativo, Configurações, Personalização e Informações do app voltam deslizando suave, do mesmo jeito que entram; troca de aba, folhas e janelas também fecham animadas, sem corte seco.

## Melhorado

- Resumo de notas não some mais: ao apagar a última avaliação, o bloco apenas zera — média descendo até 0,0, estrelas esvaziando, barras descendo e 0 avaliações — mantendo o card no lugar, sem a tela saltar. Ao publicar, os valores sobem e preenchem do mesmo jeito.
- Segurança dos dados abre e fecha sincronizada: a setinha e o conteúdo andam juntos, sem o card parecer ficar aberto nem a tela pular. O mesmo acerto vale para os outros expansíveis (Suporte para apps, Seus aplicativos e menus).`;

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
