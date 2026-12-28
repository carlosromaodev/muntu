import React, { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { C, T } from './theme';
import { haptic, RM } from './motion';
import { Btn2, Mini, P } from './ui';
import { openSettings } from './lib/access';

/**
 * Leitor de QR com a câmara (convites). Pede o acesso à
 * câmara só quando a pessoa abre o leitor e explica o porquê antes.
 */
export function QrScanner({ onCode, hint, accept }: { onCode: (code: string) => void; hint: string; accept?: (raw: string) => string | null }) {
  const [perm, ask] = useCameraPermissions();
  const done = useRef(false);
  const [bad, setBad] = useState(false);
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withRepeat(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.quad), reduceMotion: RM }), -1, true);
  }, [y]);
  const line = useAnimatedStyle(() => ({ top: `${12 + y.value * 76}%` }));
  if (!perm) return <View style={{ aspectRatio: 1, backgroundColor: C.dk2 }} />;
  if (!perm.granted)
    return (
      <View style={{ aspectRatio: 1, backgroundColor: C.dk2, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
        <Text style={[T.lab, { color: C.dkMuted }]}>Câmara</Text>
        <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 15, lineHeight: 21, color: C.paper, textAlign: 'center' }}>Para ler o QR, o MUNTU precisa da câmara. Só a usa enquanto este ecrã está aberto.</Text>
        {perm.canAskAgain ? <Mini label="Permitir câmara" filled onPress={() => ask()} /> : <Btn2 label="Abrir definições" onPress={() => openSettings()} />}
      </View>
    );
  return (
    <View style={{ aspectRatio: 1, backgroundColor: C.ink, overflow: 'hidden' }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          if (done.current) return;
          const v = accept ? accept(data) : data;
          if (!v) {
            if (!bad) setBad(true);
            return;
          }
          done.current = true;
          haptic('success');
          onCode(v);
          setTimeout(() => (done.current = false), 2500);
        }}
      />
      <View pointerEvents="none" style={{ position: 'absolute', left: '18%', right: '18%', top: '18%', bottom: '18%', borderWidth: 3, borderColor: C.accent }} />
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: '20%', right: '20%', height: 2, backgroundColor: C.accent }, line]} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 10, alignItems: 'center' }}>
        <Text style={[T.lab, { color: C.paper, backgroundColor: 'rgba(29,28,26,0.6)', paddingHorizontal: 8, paddingVertical: 4 }]}>{bad ? 'Este QR não é deste tipo' : hint}</Text>
      </View>
      {Platform.OS === 'web' ? null : null}
    </View>
  );
}
