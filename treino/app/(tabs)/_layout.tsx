import React from 'react';
import { Tabs } from 'expo-router/tabs';
import { C } from '../../src/theme';
import { TabBar, TABS } from '../../src/TabBar';

/** Quatro separadores fixos; durante uma actividade a barra desaparece (as actividades abrem por cima). */
export default function TabsLayout() {
  return (
    <Tabs tabBar={() => <TabBar />} screenOptions={{ headerShown: false, animation: 'fade', sceneStyle: { backgroundColor: C.paper, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, overflow: 'hidden' } }}>
      {TABS.map((t) => (
        <Tabs.Screen key={t.route} name={t.route} options={{ title: t.label }} />
      ))}
      <Tabs.Screen name="treinar" options={{href:null}} />
    </Tabs>
  );
}
