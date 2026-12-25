// Aviso de versão nova, uma vez por aplicativo+versão:
// 1. Push instantâneo: o aparelho registra o token no servidor da loja e,
//    quando uma release sai no GitHub, a notificação chega na hora, mesmo
//    com o app fechado (webhook -> servidor -> Expo Push).
// 2. Rede de segurança local: ao abrir/voltar, o catálogo atual é
//    conferido e avisa localmente — sem repetir o que o push já avisou
//    (mesmo registro de versões notificadas).
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Alert, Platform } from 'react-native';
import appConfig from '../app.json';
import { registerPushToken } from './api';
import { actionFor } from './installed';
import type { CatalogApp, InstalledInfo } from './types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const NOTIFIED_KEY = 'i3store:notified-updates:v1';
const ASKED_KEY = 'i3store:notif-asked:v1';
const PUSH_REGISTERED_KEY = 'i3store:push-registered:v1';

async function readNotified(): Promise<Record<string, string>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(NOTIFIED_KEY)) || '{}');
  } catch {
    return {};
  }
}

async function markNotified(appId: string, version: string): Promise<void> {
  const notified = await readNotified();
  if (notified[appId] === version) return;
  notified[appId] = version;
  await AsyncStorage.setItem(NOTIFIED_KEY, JSON.stringify(notified)).catch(() => {});
}

// Push que chegou (app aberto) ou foi tocado já conta como avisado: o
// aviso local não repete a mesma versão depois.
try {
  const onPush = (data: any) => {
    if (data?.type === 'store-update' && typeof data?.appId === 'string'
      && typeof data?.version === 'string') {
      void markNotified(data.appId, data.version);
    }
  };
  Notifications.addNotificationReceivedListener((n) => onPush(n.request.content.data));
  Notifications.addNotificationResponseReceivedListener((r) =>
    onPush(r.notification.request.content.data),
  );
} catch {}

/** Registra o aparelho no servidor da loja para o push instantâneo.
 *  Só com a permissão de notificação já concedida (não pede aqui).
 *  Silencioso se falhar: o aviso local continua como reserva. */
export async function registerForPush(): Promise<void> {
  try {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') return;
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== 'granted') return;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('atualizacoes', {
        name: 'Atualizações de aplicativos',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    // O projectId do Expo fica em extra.eas.projectId do app.json. Sem
    // ele (projeto ainda não ligado), tenta sem e captura o erro sem
    // quebrar — nesse estado o token não sai e só o aviso local vale.
    const projectId = (appConfig.expo as any)?.extra?.eas?.projectId;
    const token = (
      await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)
    ).data;
    if (!token) return;
    const saved = await AsyncStorage.getItem(PUSH_REGISTERED_KEY).catch(() => null);
    const [savedToken, savedAt] = (saved ?? '').split('|');
    // Reconfirma 1x por dia (ex.: login feito depois liga o aparelho à
    // conta); o servidor não regrava no KV se nada mudou.
    if (savedToken === token && Date.now() - Number(savedAt || 0) < 24 * 3600 * 1000) return;
    await registerPushToken(token, Platform.OS, String(appConfig.expo.version ?? ''));
    await AsyncStorage.setItem(PUSH_REGISTERED_KEY, `${token}|${Date.now()}`).catch(() => {});
  } catch {}
}

async function ensurePermissionPolite(): Promise<boolean> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('atualizacoes', {
        name: 'Atualizações de aplicativos',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status === 'granted') return true;
    const asked = await AsyncStorage.getItem(ASKED_KEY);
    if (!asked) {
      // Explica antes de pedir, uma única vez.
      await AsyncStorage.setItem(ASKED_KEY, '1').catch(() => {});
      const ok = await new Promise<boolean>((resolve) => {
        Alert.alert(
          'Avisar de versão nova?',
          'A i3-Store pode te avisar por notificação quando sair uma versão nova dos seus aplicativos. Você pode mudar isso depois nas configurações do celular.',
          [
            { text: 'Agora não', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Pode avisar', onPress: () => resolve(true) },
          ],
        );
      });
      if (!ok) return false;
    }
    const res = await Notifications.requestPermissionsAsync();
    return res.status === 'granted';
  } catch {
    return false;
  }
}

export async function notifyUpdates(
  apps: CatalogApp[],
  installed: Record<string, InstalledInfo>,
): Promise<void> {
  // Ao abrir/voltar: mantém o registro do push instantâneo em dia.
  void registerForPush();
  const updates = apps.filter((a) => actionFor(a, installed[a.id]) === 'update');
  if (!updates.length) return;
  const notified = await readNotified();
  // O push instantâneo já pode estar na barra: não duplicar o aviso.
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    for (const n of presented) {
      const d: any = n.request.content.data;
      if (d?.type === 'store-update' && typeof d?.appId === 'string'
        && typeof d?.version === 'string' && notified[d.appId] !== d.version) {
        notified[d.appId] = d.version;
        await AsyncStorage.setItem(NOTIFIED_KEY, JSON.stringify(notified)).catch(() => {});
      }
    }
  } catch {}
  const fresh = updates.filter((a) => a.version && notified[a.id] !== a.version);
  if (!fresh.length) return;
  if (!(await ensurePermissionPolite())) return;
  // Permissão recém-concedida: já registra para o push instantâneo.
  void registerForPush();
  for (const a of fresh) {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `${a.name} tem versão nova`,
          body: `A versão ${a.version} já está na i3-Store. Toque para atualizar.`,
          data: { type: 'store-update', appId: a.id, version: a.version },
        },
        trigger: Platform.OS === 'android' ? { channelId: 'atualizacoes' } : null,
      });
      notified[a.id] = a.version!;
    } catch {}
  }
  await AsyncStorage.setItem(NOTIFIED_KEY, JSON.stringify(notified)).catch(() => {});
}
