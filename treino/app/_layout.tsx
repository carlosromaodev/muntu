import React, { useEffect } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Outfit_300Light, Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold } from '@expo-google-fonts/outfit';
import { C } from '../src/theme';
import {competitionRoute} from '../src/lib/competition-routes';
import {socialRoute} from '../src/lib/social-routes';
import { FrameCtx, MAX_W } from '../src/responsive';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Ecrãs ao vivo (grafite, sobem de baixo, sem gesto para sair a meio). */
const LIVE = ['corrida-grupo-ao-vivo', 'desafio/ao-vivo', 'despique-vivo/corredor', 'despique-vivo/proximo', 'foge/ao-vivo', 'gvg/piloto', 'grupo-alerta'];

/* Web: transições de cor de 200 ms nos elementos tocáveis, como nos desenhos. */
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('treino-motion')) {
  const st = document.createElement('style');
  st.id = 'treino-motion';
  st.textContent = '[role="button"],[role="tab"],[role="switch"],[role="checkbox"]{transition:background-color .2s ease,border-color .2s ease}';
  document.head.appendChild(st);
}

/** Fonte Outfit (300 a 600), gestos, área segura e pilha nativa. A app abre na intro. */
export default function Layout() {
  const [loaded, error] = useFonts({ Outfit_300Light, Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold });
  const ready = loaded || !!error;
  // Tablet e web de computador: a app fica numa coluna de telemóvel ao centro, com grafite à volta.
  const win = useWindowDimensions();
  const frame = { width: Math.min(win.width, MAX_W), height: win.height };
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#fff' }}>
      <SafeAreaProvider>
        <FrameCtx.Provider value={frame}>
        <View style={{ flex: 1, backgroundColor: '#fff', alignItems: 'center' }}>
          <View style={{ flex: 1, width: frame.width, overflow: 'hidden' }}>
          {ready ? (
            <Stack
              screenOptions={({route})=>({
                headerShown: false,
                contentStyle: { backgroundColor: C.paper },
                animation: (competitionRoute(route.name)&&!competitionRoute(route.name)?.live||socialRoute(route.name))?'fade':Platform.OS === 'android' ? 'slide_from_right' : 'default',
                gestureEnabled: true,
                fullScreenGestureEnabled: true,
              })}
            >
              <Stack.Screen name="index" options={{ animation: 'none', contentStyle: { backgroundColor: '#fff' } }} />
              <Stack.Screen name="boas-vindas" options={{ animation: 'fade', gestureEnabled: false, navigationBarColor: C.ink }} />
              <Stack.Screen name="(tabs)" options={{ animation: 'fade', gestureEnabled: false, navigationBarColor: C.ink, contentStyle: { backgroundColor: C.ink } }} />
              <Stack.Screen name="conta/numero" options={{ animation: 'fade' }} />
              <Stack.Screen name="conta/pronto" options={{ animation: 'fade', gestureEnabled: false, contentStyle: { backgroundColor: C.accent } }} />
              {['correr', 'temporizador', 'race/ao-vivo', 'shadow/ao-vivo', 'territorio/fechar', ...LIVE].map((n) => (
                <Stack.Screen key={n} name={n} options={{ animation: 'slide_from_bottom', gestureEnabled: false, contentStyle: { backgroundColor: C.ink } }} />
              ))}
            </Stack>
          ) : null}
          </View>
        </View>
        </FrameCtx.Provider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
