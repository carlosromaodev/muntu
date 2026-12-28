import React, { useEffect, useRef, useState } from 'react';
import { Platform, RefreshControl, ScrollView, ScrollViewProps, View } from 'react-native';
import { GestureDetector, GestureStateManager, useManualGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { MuntuMark } from '../brand/Mark';
import { haptic } from '../lib/haptics';
import { useMotionPreference } from '../shell/MotionPreference';
import { C } from '../theme/tokens';
import { timing } from '../ui/motion';

const android = Platform.OS === 'android';
const duration = 700;
export const RefreshAction = React.createContext<(() => void) | undefined>(undefined);

/** Só o RefreshControl determina se o gesto completou uma actualização. */
export function RefreshPage({ onScroll, ...props }: ScrollViewProps) {
  const refreshAction = React.useContext(RefreshAction);
  const [refreshing, setRefreshing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reduced = useMotionPreference();
  const pull = useSharedValue(0);
  const spin = useSharedValue(0);
  const atTop = useSharedValue(true);
  const start = useSharedValue(0);

  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current);
  }, []);

  React.useLayoutEffect(() => {
    if (reduced) {
      cancelAnimation(spin);
      spin.value = 0;
    }
  }, [reduced, spin]);

  function refresh() {
    if (timer.current !== null) return;
    setRefreshing(true);
    refreshAction?.();
    haptic('select');
    pull.value = 1;
    spin.value = 0;
    if (!reduced) {
      // A preferência actual já foi consultada acima. O valor do Reanimated
      // é o do arranque e pode já ter sido desactivado nas definições.
      spin.value = withTiming(180, { duration, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.Never });
    }
    timer.current = setTimeout(() => {
      timer.current = null;
      setRefreshing(false);
      pull.value = withTiming(0, timing(145));
    }, duration);
  }

  // O Android não envia deslocamentos negativos. Este observador passivo
  // segue o dedo sem activar um segundo gesto nem substituir o controlo.
  const observe = useManualGesture({
    enabled: android && !refreshing,
    cancelsJSResponder: false,
    onTouchesDown: (event) => {
      'worklet';
      const finger = event.allTouches[0];
      if (!finger || !atTop.value || event.numberOfTouches !== 1) {
        GestureStateManager.fail(event.handlerTag);
        return;
      }
      start.value = finger.absoluteY;
    },
    onTouchesMove: (event) => {
      'worklet';
      const finger = event.allTouches[0];
      if (finger && atTop.value) pull.value = Math.min(1, Math.max(0, (finger.absoluteY - start.value - 10) / 128));
    },
    onTouchesUp: (event) => {
      'worklet';
      GestureStateManager.fail(event.handlerTag);
    },
    onFinalize: () => {
      'worklet';
      pull.value = withTiming(0, { duration: 220 });
    },
  });

  const indicator = useAnimatedStyle(() => {
    const progress = refreshing ? 1 : pull.value;
    return {
      opacity: Math.min(1, progress * 2),
      transform: reduced ? [] : [
        { translateY: (progress - 1) * 36 },
        { rotate: `${45 * progress + spin.value}deg` },
      ],
    };
  });

  const body = (
    <ScrollView
      scrollEventThrottle={16}
      {...props}
      onScroll={(event) => {
        const y = event.nativeEvent.contentOffset.y;
        if (android) {
          atTop.value = y <= 0;
        } else if (!timer.current) {
          pull.value = Math.min(1, Math.max(0, -y / 75));
        }
        onScroll?.(event);
      }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor="transparent"
          colors={['transparent']}
          progressBackgroundColor="transparent"
          progressViewOffset={android ? -240 : 0}
        />
      }
    />
  );

  return (
    <View style={{ flex: 1, overflow: 'hidden' }}>
      {android ? <GestureDetector gesture={observe}>{body}</GestureDetector> : body}
      <Animated.View
        pointerEvents="none"
        accessible={refreshing}
        accessibilityElementsHidden={!refreshing}
        importantForAccessibility={refreshing ? 'yes' : 'no-hide-descendants'}
        accessibilityRole="progressbar"
        accessibilityLiveRegion="polite"
        accessibilityLabel={refreshing ? 'A actualizar' : undefined}
        accessibilityState={{ busy: refreshing }}
        style={[{
          position: 'absolute', top: 8, alignSelf: 'center', padding: 8, borderRadius: 24,
          backgroundColor: C.paper, borderWidth: 1, borderColor: C.line,
        }, indicator]}
      >
        <MuntuMark variant="C" size={28} color={C.accent} />
      </Animated.View>
    </View>
  );
}
