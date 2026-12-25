// Notificação local de versão nova: verifica ao abrir e ao voltar ao app.
// Uma vez por aplicativo+versão. Sem push remoto (nenhum passo novo).
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Alert, Platform } from 'react-native';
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
  const updates = apps.filter((a) => actionFor(a, installed[a.id]) === 'update');
  if (!updates.length) return;
  let notified: Record<string, string> = {};
  try {
    notified = JSON.parse((await AsyncStorage.getItem(NOTIFIED_KEY)) || '{}');
  } catch {}
  const fresh = updates.filter((a) => a.version && notified[a.id] !== a.version);
  if (!fresh.length) return;
  if (!(await ensurePermissionPolite())) return;
  for (const a of fresh) {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `${a.name} tem versão nova`,
          body: `A versão ${a.version} já está na i3-Store. Toque para atualizar.`,
          data: { appId: a.id },
        },
        trigger: Platform.OS === 'android' ? { channelId: 'atualizacoes' } : null,
      });
      notified[a.id] = a.version!;
    } catch {}
  }
  await AsyncStorage.setItem(NOTIFIED_KEY, JSON.stringify(notified)).catch(() => {});
}
