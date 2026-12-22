import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { DIAS_AGENDADOS } from "./lembrete-regras";

/** Acesso às notificações do aparelho. Na web vale o arquivo `notificacoes.web.ts` (sem suporte). */
export const temNotificacoes = true;

const CANAL = "lembretes";
const id = (n: number): string => `mef-lembrete-${n}`;

/** Texto neutro: aparece na tela bloqueada e não pode revelar nada sobre a pessoa (SAFETY_AND_PRIVACY.md). */
export const TEXTO_LEMBRETE = { title: "Mente em Foco", body: "Seu lembrete está disponível." } as const;

export type Permissao = "sim" | "nao" | "bloqueada";

function interpretar(p: Notifications.NotificationPermissionsStatus): Permissao {
  // eslint-disable-next-line import/namespace -- existe na biblioteca; o lint não reconhece o enum compilado
  if (p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) return "sim";
  return p.canAskAgain ? "nao" : "bloqueada";
}

async function prepararCanal(): Promise<void> {
  if (Platform.OS !== "android") return;
  // eslint-disable-next-line import/namespace -- existe na biblioteca; o lint não reconhece o enum compilado
  await Notifications.setNotificationChannelAsync(CANAL, { name: "Lembretes", importance: Notifications.AndroidImportance.DEFAULT });
}

export const verPermissao = async (): Promise<Permissao> => interpretar(await Notifications.getPermissionsAsync());

/** Só é chamada quando a pessoa liga o lembrete. No Android o canal precisa existir antes do pedido. */
export async function pedirPermissao(): Promise<Permissao> {
  await prepararCanal();
  return interpretar(await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } }));
}

export async function cancelarLembretes(): Promise<void> {
  for (let n = 0; n < DIAS_AGENDADOS; n++) await Notifications.cancelScheduledNotificationAsync(id(n));
}

/** Troca todos os avisos agendados pelos das datas recebidas. */
export async function agendarLembretes(datas: Date[]): Promise<void> {
  await cancelarLembretes();
  await prepararCanal();
  for (const [n, date] of datas.entries()) {
    await Notifications.scheduleNotificationAsync({
      identifier: id(n),
      content: { ...TEXTO_LEMBRETE },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CANAL },
    });
  }
}

/** Com o app aberto, o aviso aparece sem som. */
export function configurarNotificacoes(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}
