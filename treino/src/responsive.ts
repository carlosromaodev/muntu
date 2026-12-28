import { createContext, useContext } from 'react';
import { useWindowDimensions } from 'react-native';

/**
 * Responsividade. A app é desenhada para 390 × 844 (iPhone 14). Em ecrãs
 * pequenos (iPhone SE, Android de 5") os números grandes encolhem; em tablets e
 * na web de computador a app fica numa coluna de telemóvel ao centro.
 */
export const DESIGN = { w: 390, h: 844 } as const;
/** Largura máxima da coluna da app (tablet, web de computador). */
export const MAX_W = 520;

/** Tamanho da coluna onde a app desenha (pode ser menor que a janela). */
export const FrameCtx = createContext<{ width: number; height: number } | null>(null);

export function useFrame() {
  const win = useWindowDimensions();
  return useContext(FrameCtx) ?? { width: Math.min(win.width, MAX_W), height: win.height };
}

/**
 * Factor para números e blocos grandes: 1 no desenho, até 0,72 num ecrã baixo
 * e estreito, até 1,1 num ecrã maior. O texto normal não muda (respeita o
 * tamanho de letra do sistema).
 */
export function useFit() {
  const { width, height } = useFrame();
  const k = Math.max(0.72, Math.min(1.1, Math.min(width / DESIGN.w, height / DESIGN.h)));
  return { k, fit: (n: number) => Math.round(n * k), compact: height < 700 || width < 360 };
}
