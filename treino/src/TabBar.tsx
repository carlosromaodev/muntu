import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, useReducedMotion, withSpring, withTiming } from 'react-native-reanimated';
import { useHomeRunUI } from './lib/home-run-ui';
import {useCommunityUI} from './lib/community-ui';
import {socialRoute} from './lib/social-routes';
import {competitionRoute} from './lib/competition-routes';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import { Icon, IconName } from './brand';
import { C, T } from './theme';
import { haptic } from './motion';
import { useDockSystemBar } from './dock-system-bar';

/** Os quatro separadores fixos do desenho (N1 a N5). */
export const TABS: { route: string; label: string; icon: IconName }[] = [
  { route: 'inicio', label: 'Início', icon: 'home' },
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
  const homeBusy=useHomeRunUI(x=>x.active||x.preparing);
  const community=path==='/comunidade'||active==='comunidade'||path==='/perfil'||active==='perfil'||!!socialRoute(path);
  const detail=!!active&&!!(socialRoute(path)||competitionRoute(path));
  const hidden=community||detail||(!active&&path==='/inicio'&&homeBusy);
  useEffect(()=>{if(!active&&(path==='/inicio'||path==='/competir'||path==='/perfil'))useCommunityUI.getState().rememberTab(path.slice(1) as "inicio"|"competir"|"perfil");},[path,active]);
  const reduce = useReducedMotion();
  const visible = useSharedValue(hidden ? 0 : 1);
  useEffect(() => { visible.value = reduce ? Number(!hidden) : community?withTiming(Number(!hidden),{duration:320}):withSpring(Number(!hidden), { stiffness: 280, damping: 29, mass: .85, overshootClamping: true }); }, [hidden, reduce, visible,community]);
  const barStyle = useAnimatedStyle(() => ({ height: ins.bottom + 60 * visible.value }));
  const itemsStyle = useAnimatedStyle(() => ({ opacity: visible.value, transform: [{ translateY: (1 - visible.value) * 32 }] }));
  const idx = Math.max(0, TABS.findIndex((t) => (active ? t.route === (active==='treinar'?'inicio':active) : path === `/${t.route}`)));
  return (
    <Animated.View testID="run-tab-dock" style={[{ overflow: 'hidden', backgroundColor: C.ink }, barStyle]} pointerEvents={hidden ? 'none' : 'auto'} aria-hidden={hidden} accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}>
      <Animated.View style={[{ flexDirection: 'row', height: 60 }, itemsStyle]}>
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
      </Animated.View>
    </Animated.View>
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
