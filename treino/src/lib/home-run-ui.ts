import { create } from 'zustand';

/** Estado transitório, nunca guardado no disco. A barra de separadores recolhe
 * enquanto a sessão de corrida ocupa o próprio Início. */
export const useHomeRunUI = create<{ active: boolean; setActive: (active: boolean) => void }>(set => ({
  active: false, setActive: active => set({ active }),
}));
