import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import { Icon, IconName } from './brand';
import { C, T } from './theme';
import { haptic } from './motion';
import { useDockSystemBar } from './dock-system-bar';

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
 * Barra de separadores: o ícone activo usa o laranja da marca, sem traço ou ponto.
 * Com `active`, aparece também nas telas de detalhe que o desenho mostra com a barra
 * (Notificações, Rankings, Carteira…): tocar no separador volta à raiz dele.
 */
export function TabBar({ active }: { active?: TabRoute } = {}) {
  const path = usePathname();
  const ins = useSafeAreaInsets();
  useDockSystemBar();
  const idx = Math.max(0, TABS.findIndex((t) => (active ? t.route === active : path === `/${t.route}`)));
  return (
    <View
      style={{ flexDirection: 'row', height: 64 + ins.bottom, paddingBottom: ins.bottom, backgroundColor: C.ink }}
    >
      {TABS.map((t, i) => {
        const on = i === idx;
        const iconColor = on ? C.accent : C.dkMuted;
        const labelColor = on ? C.paper : C.dkMuted;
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
            <Icon name={t.icon} size={20} color={iconColor} />
            <Text style={[T.tab, { color: labelColor }]} numberOfLines={1}>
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
    <View style={{ flex: 1, backgroundColor: C.ink }}>
      <View style={{ flex: 1, backgroundColor: C.paper, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, overflow: 'hidden' }}>{children}</View>
      <TabBar active={tab} />
    </View>
  );
}
