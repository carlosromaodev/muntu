import React, { createContext, useContext, useEffect, useState } from 'react';
import { AccessibilityInfo, AppState, Platform } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

const MotionPreference = createContext(false);
export const useMotionPreference = () => useContext(MotionPreference);

/** Uma subscrição para a intro e todas as páginas, incluindo as já abertas. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  const initial = useReducedMotion();
  const [reduced, setReduced] = useState(initial);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let revision = 0;
    function read() {
      const request = ++revision;
      AccessibilityInfo.isReduceMotionEnabled().then((value) => {
        // Uma leitura antiga não deve substituir uma mudança mais recente.
        if (request === revision) setReduced(value);
      }).catch(() => {});
    }
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      revision++;
      setReduced(value);
    });
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') read();
    });
    read();
    return () => {
      revision++;
      motion.remove();
      app.remove();
    };
  }, []);

  return <MotionPreference.Provider value={reduced}>{children}</MotionPreference.Provider>;
}
