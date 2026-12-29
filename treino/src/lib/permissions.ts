import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import {DEMO_WORLD,DEMO_CENTER} from './demo-config';

/**
 * Permissões do telemóvel, pedidas só quando fazem falta e sempre com o porquê
 * no ecrã antes do pedido do sistema (ecrã Permissões, passo final da conta).
 *  - Localização "durante a utilização": gravar actividades, território, mapa.
 *  - Notificações: lembretes, competições, quem te desafia.
 * Ler as notificações de outras apps não é permitido a apps de terceiros no
 * iPhone e no Android só com um serviço especial; o MUNTU não precisa disso.
 */
export type Perm = 'granted' | 'denied' | 'undetermined';

export async function locationStatus(): Promise<Perm> {
  if(DEMO_WORLD)return 'granted';
  try {
    return (await Location.getForegroundPermissionsAsync()).status as Perm;
  } catch {
    return 'undetermined';
  }
}
export async function askLocation(): Promise<Perm> {
  if(DEMO_WORLD)return 'granted';
  try {
    const r = await Location.requestForegroundPermissionsAsync();
    return r.status as Perm;
  } catch {
    return 'denied';
  }
}
export async function currentPosition() {
  if(DEMO_WORLD)return {...DEMO_CENTER,accuracy:5,altitude:null,altitudeAccuracy:null,heading:null,speed:0};
  const p = await Location.getLastKnownPositionAsync().catch(() => null);
  if (p && Date.now() - p.timestamp < 5 * 60_000) return p.coords;
  const c = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return c.coords;
}

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export async function notifyStatus(): Promise<Perm> {
  if (Platform.OS === 'web') return typeof Notification !== 'undefined' ? (Notification.permission === 'default' ? 'undetermined' : (Notification.permission as Perm)) : 'denied';
  try {
    return (await Notifications.getPermissionsAsync()).status as Perm;
  } catch {
    return 'undetermined';
  }
}
export async function askNotify(): Promise<Perm> {
  if (Platform.OS === 'web') {
    if (typeof Notification === 'undefined') return 'denied';
    const r = await Notification.requestPermission();
    return r === 'default' ? 'undetermined' : (r as Perm);
  }
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('treinos', { name: 'MUNTU RUN', importance: Notifications.AndroidImportance.DEFAULT, vibrationPattern: [0, 120], lightColor: '#c8640c' });
    }
    const r = await Notifications.requestPermissionsAsync();
    return r.status as Perm;
  } catch {
    return 'denied';
  }
}

const REMINDER_ID = 'lembrete-diario';
/** Lembrete diário à hora escolhida (07:00 por omissão). Local: funciona sem servidor e no Expo Go. */
export async function setDailyReminder(on: boolean, hour = 7, minute = 0) {
  if (Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => {});
  if (!on) return;
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: { title: 'MUNTU RUN', body: 'Uma corrida hoje mantém a tua sequência de semanas.' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: 'treinos' },
  });
}
/** Mostra já um aviso no telemóvel (ex.: avisos novos do servidor). */
export async function localNotify(title: string, body: string) {
  if(DEMO_WORLD)return;
  if (Platform.OS === 'web') {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification(title, { body });
    return;
  }
  if ((await notifyStatus()) !== 'granted') return;
  await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null }).catch(() => {});
}
