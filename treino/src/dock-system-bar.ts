import { useCallback } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { NavigationBar } from 'expo-navigation-bar';

/** The app draws the dock behind the Android system inset; only the
 * OS-owned navigation glyphs need their contrast adjusted. */
export function useDockSystemBar() {
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    NavigationBar.setStyle('light');
    return () => NavigationBar.setStyle('auto');
  }, []));
}
