import { create } from 'zustand';

/** Estado transitório, nunca guardado no disco. A barra de separadores recolhe
 * enquanto a sessão de corrida ocupa o próprio Início. */
export const useHomeRunUI = create<{ active: boolean; preparing:boolean; request:number; pendingCode:string|null;setPendingCode:(code:string|null)=>void;setPreparing:(preparing:boolean)=>void; requestPrepare:()=>void; setActive: (active: boolean) => void }>(set => ({
  active: false, preparing:false, request:0,pendingCode:null,setPendingCode:pendingCode=>set({pendingCode}),setPreparing:preparing=>set({preparing}),requestPrepare:()=>set(s=>({request:s.request+1})), setActive: active => set({ active }),
}));
