import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import { Icon, IconName } from './brand';
import { C, T } from './theme';
import { haptic, timing } from './motion';

/** Os cinco separadores fixos do desenho (N1 a N5). */
export const TABS: { route: string; label: string; icon: IconName }[] = [
  { route: 'inicio', label: 'Início', icon: 'home' },
  { route: 'treinar', label: 'Correr', icon: 'run' },
  { route: 'competir', label: 'Competir', icon: 'compete' },
  { route: 'comunidade', label: 'Comunidade', icon: 'community' },
  { route: 'perfil', label: 'Perfil', icon: 'profile' },
];

export type TabRoute = 'inicio' | 'treinar' | 'competir' | 'comunidade' | 'perfil';
/**
 * Barra de separadores: o traço laranja de 3 px desliza para o separador activo.
 * Com `active`, aparece também nas telas de detalhe que o desenho mostra com a barra
 * (Notificações, Rankings, Carteira…): tocar no separador volta à raiz dele.
 */
export function TabBar({ active }: { active?: TabRoute } = {}) {
  const path = usePathname();
  const ins = useSafeAreaInsets();
  const idx = Math.max(0, TABS.findIndex((t) => (active ? t.route === active : path === `/${t.route}`)));
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  const cell = w / TABS.length;
  useEffect(() => {
    x.value = withTiming(idx * cell, timing(260));
  }, [idx, cell, x]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', height: 62 + ins.bottom, paddingBottom: ins.bottom, borderTopWidth: 1, borderColor: C.line, backgroundColor: C.paper }}
    >
      {cell > 0 ? <Animated.View style={[{ position: 'absolute', top: 0, left: 0, width: cell, height: 3, backgroundColor: C.accent }, a]} /> : null}
      {TABS.map((t, i) => {
        const on = i === idx;
        const col = on ? C.ink : C.muted;
        return (
          <Pressable
            key={t.route}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.label}
            onPress={() => {
              if (on && !active) return;
              haptic('select');
              if (active && router.canDismiss()) router.dismissAll();
              router.navigate(`/${t.route}` as never);
            }}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5 }}
          >
            <Icon name={t.icon} size={20} color={col} />
            <Text style={[T.tab, { color: col }]} numberOfLines={1}>
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Tela de detalhe com a barra por baixo (as rotas geradas usam isto; ver tools/rotas-separador.json). */
export function WithTab({ tab, children }: { tab: TabRoute; children: React.ReactNode }) {
  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <View style={{ flex: 1 }}>{children}</View>
      <TabBar active={tab} />
    </View>
  );
}
