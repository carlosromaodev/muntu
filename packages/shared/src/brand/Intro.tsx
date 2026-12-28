import React, { useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';
import { haptic } from '../lib/haptics';
import { useMotionPreference } from '../shell/MotionPreference';
import { useMuntu } from '../store/useMuntu';
import { C, GUTTER } from '../theme/tokens';
import { Press } from '../ui/Press';
import { Txt } from '../ui/Txt';
import { MuntuLogo } from './Logo';

type Phase = 'intro' | 'ready' | 'closing';

export function Intro({ onFinish }: { onFinish: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compact = height - insets.top - insets.bottom < 520;
  const reduced = useMotionPreference();
  const path = usePathname();
  const role = useMuntu((s) => s.role);
  const welcome = path === '/' && role === null;
  const [phase, setPhase] = useState<Phase>('intro');
  const started = useRef(false);
  const time = useRef(new Animated.Value(0)).current;
  const interactive = phase === 'ready' && welcome;

  // Uma sessão ou ligação direta dispensa o botão, mesmo se chegar durante a receção.
  useLayoutEffect(() => {
    if (phase === 'ready' && !welcome) onFinish();
  }, [onFinish, phase, welcome]);

  // O tempo para em 1 durante a receção. Só o toque inicia a saída até 2.
  useLayoutEffect(() => {
    if (phase === 'ready') return;
    const closing = phase === 'closing';
    if (reduced) {
      if (closing) {
        onFinish();
        return;
      }
      const timer = setTimeout(() => {
        time.setValue(1);
        setPhase('ready');
      }, 500);
      return () => clearTimeout(timer);
    }
    const animation = Animated.timing(time, {
      toValue: closing ? 2 : 1,
      duration: closing ? 200 : 1640,
      easing: closing ? Easing.out(Easing.quad) : Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start(({ finished }) => {
      if (!finished) return;
      if (closing) onFinish();
      else setPhase('ready');
    });
    return () => animation.stop();
  }, [onFinish, phase, reduced, time]);

  function start() {
    if (!interactive || started.current) return;
    started.current = true;
    haptic('tap');
    setPhase('closing');
  }

  const rotate = time.interpolate({
    inputRange: [0, 0.06, 0.13, 0.24, 0.36, 0.48, 0.57, 1],
    outputRange: ['0deg', '3deg', '17deg', '53deg', '79deg', '88deg', '90deg', '90deg'],
  });
  const fadeIn = (from: number, to: number) => time.interpolate({
    inputRange: [from, to], outputRange: [0, 1], extrapolate: 'clamp',
  });
  const opacity = time.interpolate({
    inputRange: welcome ? [1, 2] : [0.87, 1], outputRange: [1, 0], extrapolate: 'clamp',
  });
  const lift = time.interpolate({ inputRange: [0.8, 1], outputRange: [6, 0], extrapolate: 'clamp' });

  return (
    <Animated.View accessibilityViewIsModal style={[styles.screen, { opacity: reduced ? 1 : opacity }]}>
      <SafeAreaView style={styles.safe}>
        <ScrollView
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="never"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <MuntuLogo
            layout="vertical"
            size={Math.min(compact ? 40 : 52, width / 4, height / 4)}
            markStyle={reduced ? undefined : { transform: [{ rotate }] }}
            descriptorStyle={reduced ? undefined : { opacity: fadeIn(0.48, 0.68) }}
          />
          {welcome ? (
            <View
              style={[styles.welcome, { marginTop: compact ? 24 : 44, gap: compact ? 20 : 32 }]}
              pointerEvents={interactive ? 'auto' : 'none'}
              accessibilityElementsHidden={!interactive}
              importantForAccessibility={interactive ? 'auto' : 'no-hide-descendants'}
            >
              <Animated.View style={{ gap: 6, opacity: fadeIn(0.74, 0.92) }}>
                <Txt accessibilityRole="header" size={22} w={500} align="center">
                  Bem-vindo ao MUNTU
                </Txt>
                <Txt size={15} c={C.muted} align="center" style={{ lineHeight: 22 }}>
                  O teu próximo passo começa aqui.
                </Txt>
              </Animated.View>
              <Animated.View style={{ opacity: fadeIn(0.8, 1), transform: [{ translateY: lift }] }}>
                <Press
                  accessibilityLabel="Vamos começar"
                  accessibilityHint="Abre o ecrã de início de sessão"
                  focusable={interactive}
                  onPress={start}
                  feedback={false}
                  scaleTo={reduced ? 1 : 0.985}
                  style={({ pressed }) => [styles.button, pressed && { backgroundColor: C.grey }]}
                >
                  <Txt v="button" size={12} c={C.paper} align="center">Vamos começar</Txt>
                </Press>
              </Animated.View>
            </View>
          ) : null}
        </ScrollView>
        <View accessible accessibilityRole="image" accessibilityLabel="Desenvolvido pela CAVINOVA"
          style={{ alignItems: 'center', gap: 6, paddingTop: 8, paddingBottom: compact ? 10 : 20 }}>
          <Txt size={12} c={C.muted}>Desenvolvido pela</Txt>
          <Image source={require('./cavinova.png')} accessible={false} resizeMode="contain"
            fadeDuration={0} style={{ width: 108, height: 108 * 30 / 161 }} />
        </View>
      </SafeAreaView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { ...StyleSheet.absoluteFill, backgroundColor: '#fff' },
  safe: { flex: 1 },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: GUTTER },
  welcome: { width: '100%', maxWidth: 320 },
  button: {
    minHeight: 52, paddingHorizontal: 16, paddingVertical: 14,
    alignItems: 'center', justifyContent: 'center', backgroundColor: C.ink,
  },
});
