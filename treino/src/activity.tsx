import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedProps, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { router } from 'expo-router';
import { C, T } from './theme';
import { haptic, RM, timing } from './motion';
import { sound } from './sound';
import { Lab } from './ui';

const ACircle = Animated.createAnimatedComponent(Circle);

/** Relógio de actividade: conta segundos enquanto não estiver em pausa. */
export function useClock(start: number, running: boolean) {
  const [s, setS] = useState(start);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setS((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  return s;
}
export const mmss = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
export const km = (n: number) => n.toFixed(2).replace('.', ',');

/** Ponto "ao vivo" que pulsa. */
export function LiveDot({ color = C.accent }: { color?: string }) {
  const v = useSharedValue(1);
  useEffect(() => {
    v.value = withRepeat(withSequence(withTiming(0.25, { duration: 700, reduceMotion: RM }), withTiming(1, { duration: 700, reduceMotion: RM })), -1);
  }, [v]);
  const a = useAnimatedStyle(() => ({ opacity: v.value }));
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }, a]} />;
}

/**
 * Controlo de actividade do guia: pausa ao centro com 96 px, volta e terminar
 * ao lado. Terminar exige premir 2 segundos (um anel enche-se à volta).
 * Fica no terço inferior para se usar com o polegar a correr.
 */
export function ActivityControls({ paused, onToggle, onLap, onFinish, lapLabel = 'Volta' }: { paused: boolean; onToggle: () => void; onLap?: () => void; onFinish: () => void; lapLabel?: string }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 }}>
        <Side label={lapLabel} onPress={() => (haptic('tap'), onLap?.())}>
          <Text style={{ color: C.paper, fontFamily: 'Outfit_300Light', fontSize: 22 }}>↻</Text>
        </Side>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={paused ? 'Retomar' : 'Pausar'}
          onPress={() => {
            haptic('heavy');
            onToggle();
          }}
          style={({ pressed }) => ({ width: 96, height: 96, borderRadius: 48, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.95 : 1 }] })}
        >
          {paused ? (
            <View style={{ width: 0, height: 0, marginLeft: 6, borderLeftWidth: 26, borderTopWidth: 16, borderBottomWidth: 16, borderLeftColor: C.ink, borderTopColor: 'transparent', borderBottomColor: 'transparent' }} />
          ) : (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ width: 9, height: 30, backgroundColor: C.ink }} />
              <View style={{ width: 9, height: 30, backgroundColor: C.ink }} />
            </View>
          )}
        </Pressable>
        <HoldToFinish onDone={onFinish} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8 }}>
        <Lab style={{ width: 64, textAlign: 'center' }}>{lapLabel}</Lab>
        <Lab color={paused ? C.accent : undefined}>{paused ? 'Em pausa' : 'A correr'}</Lab>
        <Lab style={{ width: 64, textAlign: 'center' }}>Manter</Lab>
      </View>
    </View>
  );
}

function Side({ children, label, onPress }: { children: React.ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ width: 64, height: 64, borderRadius: 32, borderWidth: 1, borderColor: C.dkLine, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? C.dk2 : 'transparent' })}>
      {children}
    </Pressable>
  );
}

const HOLD = 2000;
const RR = 30;
const LEN = 2 * Math.PI * RR;

/** Terminar: manter premido 2 s; ao largar antes, o anel volta atrás. */
function HoldToFinish({ onDone }: { onDone: () => void }) {
  const v = useSharedValue(0);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    haptic('success');
    sound('sucesso');
    onDone();
  };
  const p = useAnimatedProps(() => ({ strokeDashoffset: LEN * (1 - v.value) }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Terminar. Manter premido dois segundos."
      onPressIn={() => {
        haptic('tap');
        v.value = withTiming(1, { duration: HOLD * (1 - v.value), easing: Easing.linear, reduceMotion: RM }, (ok) => {
          if (ok) runOnJS(finish)();
        });
      }}
      onPressOut={() => {
        cancelAnimation(v);
        if (!done.current) v.value = withTiming(0, timing(300));
      }}
      style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={64} height={64} style={{ position: 'absolute' }}>
        <Circle cx={32} cy={32} r={RR} stroke={C.dkLine} strokeWidth={2} fill="none" />
        <ACircle cx={32} cy={32} r={RR} stroke={C.accent} strokeWidth={3} fill="none" strokeDasharray={`${LEN} ${LEN}`} transform="rotate(-90 32 32)" animatedProps={p} />
      </Svg>
      <View style={{ width: 20, height: 20, backgroundColor: C.paper }} />
    </Pressable>
  );
}

/** Métrica de actividade: número Light grande e a unidade por baixo, em maiúsculas espaçadas. */
export function Metric({ n, unit, size = 30, color = C.paper }: { n: string; unit: string; size?: number; color?: string }) {
  return (
    <View style={{ gap: 4, flex: 1 }}>
      <Text style={{ fontFamily: 'Outfit_300Light', fontSize: size, lineHeight: size, color, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
        {n}
      </Text>
      <Text style={[T.lab, { color: C.dkMuted, letterSpacing: 1.6 }]}>{unit}</Text>
    </View>
  );
}

export const goSummary = () => router.replace('/actividade');
