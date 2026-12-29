import { create } from 'zustand';

/** Estado de apresentação apenas: a navegação global cede espaço à ilha no chat. */
export const useCommunityUI = create<{
  chatOpen: boolean;
  lastTab:"inicio"|"competir"|"perfil";
  rememberTab:(tab:"inicio"|"competir"|"perfil")=>void;
  setChatOpen: (open: boolean) => void;
}>((set) => ({
  chatOpen: false,lastTab:"inicio",rememberTab:lastTab=>set({lastTab}),
  setChatOpen: (chatOpen) => set({ chatOpen }),
}));
