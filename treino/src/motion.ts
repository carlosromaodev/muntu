import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Easing, ReduceMotion } from 'react-native-reanimated';
import { useTreino } from './store';

/**
 * Movimento do MUNTU RUN. A mesma curva do MUNTU (cubic-bezier(.2,.7,.2,1)),
 * sem molas. As entradas usam valores partilhados e withTiming em vez de
 * animações de layout, que são a parte mais frágil do Reanimated no Expo Go.
 */
export const EASE = Easing.bezier(0.2, 0.7, 0.2, 1);
/** Curva do carrossel da intro: cubic-bezier(.7,0,.2,1). */
export const EASE_CAROUSEL = Easing.bezier(0.7, 0, 0.2, 1);
export const EASE_IO = Easing.inOut(Easing.ease);

export const RM = Platform.OS === 'web' ? ReduceMotion.Never : ReduceMotion.System;

export const DUR = { press: 110, color: 200, up: 500, seg: 220, bar: 600, fill: 800 } as const;

export const timing = (duration: number = DUR.color, easing = EASE) => ({ duration, easing, reduceMotion: RM });

/*
 * Vibração: só no nativo e só se a pessoa a deixou ligada (Perfil · Som e vibração).
 * Com moderação: botões e controlos dão um toque leve; navegar em listas e
 * cartões não vibra; sucesso, aviso e "heavy" ficam para os momentos que contam
 * (fechar o círculo, recorde, mudar de fase, ficar atrás da sombra).
 */
type Kind = 'tap' | 'select' | 'success' | 'warn' | 'heavy';
export function haptic(kind: Kind = 'tap') {
  if (Platform.OS === 'web' || !useTreino.getState().haptics) return;
  const run = () => {
    switch (kind) {
      case 'select':
        return Haptics.selectionAsync();
      case 'success':
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      case 'warn':
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      case 'heavy':
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      default:
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };
  run().catch(() => {});
}
export type HapticKind = Kind;
